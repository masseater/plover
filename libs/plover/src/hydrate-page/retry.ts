import { Array as Arr, Effect, MutableRef, Result, Schedule } from "effect";
import type {
  HttpClient,
  HttpClientError,
  HttpClientRequest,
  HttpClientResponse,
} from "effect/http";

import { retried as retriedTimes } from "./framework-metrics.ts";

const RETRIES = 3;
const NO_ATTEMPTS = 0;
const FIRST_ATTEMPT = 1;
const FIRST_RETRY = "200 millis";
const TIMEOUT = 408;
const TOO_MANY = 429;
const BAD_GATEWAY = 502;
const UNAVAILABLE = 503;
const GATEWAY_TIMEOUT = 504;
const TRANSIENT = [TIMEOUT, TOO_MANY, BAD_GATEWAY, UNAVAILABLE, GATEWAY_TIMEOUT];

type Answer = HttpClientResponse.HttpClientResponse;

type Attempt = Result.Result<Answer, HttpClientError.HttpClientError>;

const settled = (attempt: Attempt): boolean =>
  Result.match(attempt, {
    onFailure: () => false,
    onSuccess: (answer) => !Arr.contains(TRANSIENT, answer.status),
  });

const retried = (
  client: HttpClient.HttpClient,
  request: HttpClientRequest.HttpClientRequest,
): Effect.Effect<Answer> =>
  Effect.gen(function* attempted() {
    const attempts = MutableRef.make(NO_ATTEMPTS);
    const attempt = yield* client.execute(request).pipe(
      Effect.result,
      Effect.tap(() => Effect.sync(() => MutableRef.increment(attempts))),
      Effect.repeat({
        until: settled,
        times: RETRIES,
        schedule: Schedule.exponential(FIRST_RETRY),
      }),
    );
    yield* retriedTimes(MutableRef.get(attempts) - FIRST_ATTEMPT, request.method);
    return yield* Effect.fromResult(attempt).pipe(Effect.orDie);
  });

/** @internal */
export const executed = (
  client: HttpClient.HttpClient,
  request: HttpClientRequest.HttpClientRequest,
): Effect.Effect<HttpClientResponse.HttpClientResponse> => {
  if (request.method === "GET") {
    return retried(client, request);
  }
  return client.execute(request).pipe(Effect.orDie);
};
