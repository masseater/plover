import { Array as Arr, Effect, Result, Schedule } from "effect";
import type {
  HttpClient,
  HttpClientError,
  HttpClientRequest,
  HttpClientResponse,
} from "effect/http";

const RETRIES = 3;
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
  client.execute(request).pipe(
    Effect.result,
    Effect.repeat({
      until: settled,
      times: RETRIES,
      schedule: Schedule.exponential(FIRST_RETRY),
    }),
    Effect.flatMap(Effect.fromResult),
    Effect.orDie,
  );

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
