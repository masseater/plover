import {
  Array as Arr,
  Effect,
  Layer,
  Number as Num,
  Option,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { Duration } from "effect";
import { FetchHttpClient, HttpClient, HttpClientError } from "effect/http";
import type { HttpClientRequest, HttpClientResponse } from "effect/http";

/**
 * @hime5 plover.safe-http.safe-http-options
 * @stability experimental
 */
export interface SafeHttpOptions {
  readonly timeout: Duration.Input;
  readonly maxBytes: number;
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
    reason: Schema.Literals(["scheme", "private", "redirect", "size", "time"]),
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

/** @internal */
export const isPrivateHost = (hostname: string): boolean => {
  const name = Str.toLowerCase(hostname);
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
        description: `plover refused a ${reason} request`,
      }),
    });

const refusedReason = (url: URL): Option.Option<Reason> => {
  if (url.protocol !== HTTPS) {
    return Option.some("scheme");
  }
  if (isPrivateHost(url.hostname)) {
    return Option.some("private");
  }
  return Option.none();
};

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

const guardedClient =
  ({ timeout, maxBytes }: SafeHttpOptions) =>
  (client: HttpClient.HttpClient): HttpClient.HttpClient =>
    client.pipe(
      HttpClient.mapRequestEffect((request) =>
        failedWith(request)(request)(refusedReason(new URL(request.url))),
      ),
      HttpClient.transform((response, request) =>
        response.pipe(
          Effect.flatMap((answer) =>
            answer.pipe(answerReason(maxBytes), failedWith(request)(answer)),
          ),
          Effect.timeoutOrElse({
            duration: timeout,
            orElse: () => Effect.fail(unsafe(request)("time")),
          }),
          Effect.provideService(FetchHttpClient.RequestInit, MANUAL_REDIRECTS),
        ),
      ),
    );

/** @stability experimental */
export const safeHttpClient = (
  options: SafeHttpOptions,
): Layer.Layer<HttpClient.HttpClient, never, HttpClient.HttpClient> => {
  const guarded = HttpClient.HttpClient.pipe(Effect.map(guardedClient(options)));
  return Layer.effect(HttpClient.HttpClient, guarded);
};
