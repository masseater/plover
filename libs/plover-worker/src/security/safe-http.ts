import { declareDestinations } from "@r_masseater/plover-model/compliance";
import {
  Array as Arr,
  Clock,
  Duration,
  Effect,
  MutableHashMap,
  Layer,
  Option,
  Record as Rec,
  Schema,
  Stream,
  pipe,
} from "effect";
import { FetchHttpClient, HttpClient, HttpClientError, HttpClientResponse } from "effect/http";
import type { HttpClientRequest } from "effect/http";

import { isPrivateHost, rootless } from "./private-host.ts";

/**
 * @hime5 plover.safe-http.safe-http-options
 * @stability experimental
 */
export interface SafeHttpOptions {
  readonly timeout: Duration.Input;
  readonly maxBytes: number;
  readonly hosts: readonly string[] | "user-supplied";
}

const taggedError = Schema.TaggedError;

/**
 * @stability experimental
 */
export class UnsafeDestination extends taggedError<
  UnsafeDestination,
  { readonly brand: unique symbol }
>()(
  "UnsafeDestination",
  {
    url: Schema.String,
    reason: Schema.Literals(["scheme", "private", "host", "redirect", "size", "time", "open"]),
  },
  { identifier: "UnsafeDestination" },
) {}

/** @hime5 plover.safe-http.https */
const HTTPS = "https:";

const hostOf = ({ hostname }: URL): string => rootless(hostname);

type Reason = UnsafeDestination["reason"];

const unsafe =
  (request: HttpClientRequest.HttpClientRequest) =>
  (reason: Reason): HttpClientError.HttpClientError =>
    new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({
        request,
        cause: UnsafeDestination.make({ url: request.url, reason }),
        description: `plover refused the request: ${reason}`,
      }),
    });

const isListed = (hosts: SafeHttpOptions["hosts"], hostname: string): boolean =>
  hosts === "user-supplied" || Arr.contains(hosts, hostname);

const refusedReason =
  (hosts: SafeHttpOptions["hosts"]) =>
  (url: URL): Option.Option<Reason> => {
    if (url.protocol !== HTTPS) {
      return Option.some("scheme");
    }
    if (isPrivateHost(url.hostname)) {
      return Option.some("private");
    }
    if (!isListed(hosts, hostOf(url))) {
      return Option.some("host");
    }
    return Option.none();
  };

/** @hime5 plover.safe-http.breaker */
interface Breaker {
  readonly failures: number;
  readonly openedAt: number;
}

/** @hime5 plover.safe-http.breakers */
const breakers = MutableHashMap.empty<string, Breaker>();

/** @hime5 plover.safe-http.closed */
const CLOSED: Breaker = { failures: 0, openedAt: 0 };

/** @hime5 plover.safe-http.trip-after */
const TRIP_AFTER = 5;

/** @hime5 plover.safe-http.cooldown */
const COOLDOWN = Duration.toMillis(Duration.fromInputUnsafe("30 seconds"));

/** @hime5 plover.safe-http.one-failure */
const ONE_FAILURE = 1;

/** @hime5 plover.safe-http.server-error */
const SERVER_ERROR = 500;

const breakerOf = (host: string): Breaker =>
  breakers.pipe(
    MutableHashMap.get(host),
    Option.getOrElse(() => CLOSED),
  );

const refusedWhileOpen = (host: string, now: number): boolean => {
  const { failures, openedAt } = breakerOf(host);
  if (failures < TRIP_AFTER) {
    return false;
  }
  if (now - openedAt < COOLDOWN) {
    return true;
  }
  MutableHashMap.set(breakers, host, { failures, openedAt: now });
  return false;
};

const recorded =
  (host: string) =>
  (failed: boolean): Effect.Effect<void> =>
    Clock.currentTimeMillis.pipe(
      Effect.flatMap((now) =>
        Effect.sync(() => {
          if (!failed) {
            MutableHashMap.remove(breakers, host);
            return;
          }
          const failures = breakerOf(host).failures + ONE_FAILURE;
          MutableHashMap.set(breakers, host, { failures, openedAt: now });
        }),
      ),
    );

const breakerReason = (url: URL): Effect.Effect<Option.Option<Reason>> =>
  Clock.currentTimeMillis.pipe(
    Effect.map((now) =>
      Option.liftPredicate("open" as const, () => refusedWhileOpen(hostOf(url), now)),
    ),
  );

/** @hime5 plover.safe-http.redirects */
const REDIRECTS: Readonly<Record<string, true>> = {
  "301": true,
  "302": true,
  "303": true,
  "307": true,
  "308": true,
};

const isRedirect = ({ status }: HttpClientResponse.HttpClientResponse): boolean =>
  Rec.has(REDIRECTS, `${status}`);

/** @hime5 plover.safe-http.read */
interface Read {
  readonly bytes: number;
  readonly chunks: readonly Uint8Array<ArrayBuffer>[];
}

/** @hime5 plover.safe-http.nothing-read */
const NOTHING_READ: Read = { bytes: 0, chunks: [] };

const withBody = (
  answer: HttpClientResponse.HttpClientResponse,
  { chunks }: Read,
): HttpClientResponse.HttpClientResponse => {
  const body = pipe(
    Option.liftPredicate(chunks, Arr.isReadonlyArrayNonEmpty),
    Option.map((found) => new Blob([...found])),
    Option.getOrNull,
  );
  const { status, headers } = answer;
  return HttpClientResponse.fromWeb(answer.request, new Response(body, { status, headers }));
};

const hasNoBody = ({ reason }: HttpClientError.HttpClientError): boolean =>
  reason instanceof HttpClientError.EmptyBodyError;

const readWithin =
  (maxBytes: number) =>
  (
    answer: HttpClientResponse.HttpClientResponse,
  ): Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError> => {
    const refused = unsafe(answer.request);
    if (isRedirect(answer)) {
      return Effect.fail(refused("redirect"));
    }
    return answer.stream.pipe(
      Stream.runFoldEffect(
        () => NOTHING_READ,
        ({ bytes, chunks }, chunk) => {
          const total = bytes + chunk.byteLength;
          if (total > maxBytes) {
            return Effect.fail(refused("size"));
          }
          return Effect.succeed({
            bytes: total,
            chunks: Arr.append(chunks, new Uint8Array(chunk)),
          });
        },
      ),
      Effect.catchIf(hasNoBody, () => Effect.succeed(NOTHING_READ)),
      Effect.map((read) => withBody(answer, read)),
    );
  };

const failedWith =
  (request: HttpClientRequest.HttpClientRequest) =>
  <Value>(
    value: Value,
  ): ((reason: Option.Option<Reason>) => Effect.Effect<Value, HttpClientError.HttpClientError>) =>
    Option.match({
      onNone: (): Effect.Effect<Value, HttpClientError.HttpClientError> => Effect.succeed(value),
      onSome: (reason: Reason) => Effect.fail(unsafe(request)(reason)),
    });

/** @hime5 plover.safe-http.manual-redirects */
const MANUAL_REDIRECTS: globalThis.RequestInit = { redirect: "manual" };

const malformed = (request: HttpClientRequest.HttpClientRequest): HttpClientError.HttpClientError =>
  new HttpClientError.HttpClientError({
    reason: new HttpClientError.InvalidUrlError({
      request,
      description: "plover sends requests only to an absolute URL",
    }),
  });

const admitted =
  (hosts: SafeHttpOptions["hosts"]) =>
  (
    request: HttpClientRequest.HttpClientRequest,
  ): Effect.Effect<HttpClientRequest.HttpClientRequest, HttpClientError.HttpClientError> => {
    if (!URL.canParse(request.url)) {
      return request.pipe(malformed, Effect.fail);
    }
    const url = new URL(request.url);
    return failedWith(request)(request)(refusedReason(hosts)(url)).pipe(
      Effect.tap(() => breakerReason(url).pipe(Effect.flatMap(failedWith(request)(request)))),
    );
  };

const tracked =
  (request: HttpClientRequest.HttpClientRequest) =>
  <Failure>(
    answer: Effect.Effect<HttpClientResponse.HttpClientResponse, Failure>,
  ): Effect.Effect<HttpClientResponse.HttpClientResponse, Failure> => {
    const host = hostOf(new URL(request.url));
    return answer.pipe(
      Effect.tap((found) => recorded(host)(found.status >= SERVER_ERROR)),
      Effect.tapError(() => recorded(host)(true)),
    );
  };

const guardedClient =
  ({ timeout, maxBytes, hosts }: SafeHttpOptions) =>
  (client: HttpClient.HttpClient): HttpClient.HttpClient =>
    client.pipe(
      HttpClient.mapRequestEffect(admitted(hosts)),
      HttpClient.transform((response, request) =>
        response.pipe(
          Effect.flatMap(readWithin(maxBytes)),
          Effect.timeoutOrElse({
            duration: timeout,
            orElse: () => Effect.fail(unsafe(request)("time")),
          }),
          tracked(request),
          Effect.provideService(FetchHttpClient.RequestInit, MANUAL_REDIRECTS),
        ),
      ),
    );

/** @stability experimental */
export const safeHttpClient = (
  options: SafeHttpOptions,
): Layer.Layer<HttpClient.HttpClient, never, HttpClient.HttpClient> => {
  declareDestinations(options.hosts);
  const guarded = HttpClient.HttpClient.pipe(Effect.map(guardedClient(options)));
  return Layer.effect(HttpClient.HttpClient, guarded);
};
