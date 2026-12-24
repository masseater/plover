import { declareDestinations } from "@r_masseater/plover-model/compliance/index.ts";
import {
  Array as Arr,
  Clock,
  Duration,
  Effect,
  MutableHashMap,
  Layer,
  Number as Num,
  Option,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { FetchHttpClient, HttpClient, HttpClientError } from "effect/http";
import type { HttpClientRequest, HttpClientResponse } from "effect/http";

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

/** @hime5 plover.safe-http.blocked-names */
const BLOCKED_NAMES: ReadonlySet<string> = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata",
  "instance-data",
]);

/** @hime5 plover.safe-http.blocked-suffixes */
const BLOCKED_SUFFIXES = [".localhost", ".internal", ".local"];

/** @hime5 plover.safe-http.private-v4 */
const PRIVATE_V4 =
  /^(?:0|10|127)\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\.|^192\.168\.|^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^(?:22[4-9]|2[3-5]\d)\./u;

/** @hime5 plover.safe-http.private-v6 */
const PRIVATE_V6 = /^\[(?:::1?|f[cd]|fe[89ab]|::ffff:)/iu;

/** @hime5 plover.safe-http.https */
const HTTPS = "https:";

const rootless = (hostname: string): string => Str.replace(/\.+$/u, "")(Str.toLowerCase(hostname));

const hostOf = ({ hostname }: URL): string => rootless(hostname);

/** @internal */
export const isPrivateHost = (hostname: string): boolean => {
  const name = rootless(hostname);
  return (
    BLOCKED_NAMES.has(name) ||
    pipe(
      BLOCKED_SUFFIXES,
      Arr.some((suffix) => Str.endsWith(suffix)(name)),
    ) ||
    PRIVATE_V4.test(name) ||
    PRIVATE_V6.test(name)
  );
};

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

const isOpen = (host: string, now: number): boolean => {
  const { failures, openedAt } = breakerOf(host);
  return failures >= TRIP_AFTER && now - openedAt < COOLDOWN;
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
    Effect.map((now) => Option.liftPredicate("open" as const, () => isOpen(hostOf(url), now))),
  );

const declaredBytes = (response: HttpClientResponse.HttpClientResponse): Option.Option<number> =>
  pipe(Option.fromNullishOr(response.headers["content-length"]), Option.flatMap(Num.parse));

/** @hime5 plover.safe-http.redirection */
const REDIRECTION = 300;

/** @hime5 plover.safe-http.client-error */
const CLIENT_ERROR = 400;

const answerReason =
  (maxBytes: number) =>
  (response: HttpClientResponse.HttpClientResponse): Option.Option<Reason> => {
    if (response.status >= REDIRECTION && response.status < CLIENT_ERROR) {
      return Option.some("redirect");
    }
    if (declaredBytes(response).pipe(Option.exists((bytes) => bytes > maxBytes))) {
      return Option.some("size");
    }
    return Option.none();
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

const admitted =
  (hosts: SafeHttpOptions["hosts"]) =>
  (
    request: HttpClientRequest.HttpClientRequest,
  ): Effect.Effect<HttpClientRequest.HttpClientRequest, HttpClientError.HttpClientError> => {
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
          Effect.flatMap((answer) =>
            answer.pipe(answerReason(maxBytes), failedWith(request)(answer)),
          ),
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
