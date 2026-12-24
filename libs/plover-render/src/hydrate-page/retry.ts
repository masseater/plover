import { lostOr } from "@r_masseater/plover-model/server-failures/index.ts";
import {
  Array as Arr,
  Clock,
  Duration,
  Effect,
  MutableRef,
  Option,
  Result,
  Schedule,
} from "effect";
import { Headers } from "effect/http";
import type {
  HttpClient,
  HttpClientError,
  HttpClientRequest,
  HttpClientResponse,
} from "effect/http";

import { retried as retriedTimes } from "./framework-metrics.ts";

/** @hime5 plover.retry.retries */
const RETRIES = 3;

/** @hime5 plover.retry.first-attempt */
const FIRST_ATTEMPT = 1;

/** @hime5 plover.retry.first-retry */
const FIRST_RETRY = "200 millis";

/** @hime5 plover.retry.timeout */
const TIMEOUT = 408;

/** @hime5 plover.retry.too-many */
const TOO_MANY = 429;

/** @hime5 plover.retry.bad-gateway */
const BAD_GATEWAY = 502;

/** @hime5 plover.retry.unavailable */
const UNAVAILABLE = 503;

/** @hime5 plover.retry.gateway-timeout */
const GATEWAY_TIMEOUT = 504;

/** @hime5 plover.retry.transient */
const TRANSIENT = [TIMEOUT, TOO_MANY, BAD_GATEWAY, UNAVAILABLE, GATEWAY_TIMEOUT];

/**
 * @hime5 plover.retry.idempotency-key
 * @internal
 */
export const IDEMPOTENCY_KEY = "idempotency-key";

/** @hime5 plover.retry.answer */
type Answer = HttpClientResponse.HttpClientResponse;

/** @hime5 plover.retry.attempt */
type Attempt = Result.Result<Answer, HttpClientError.HttpClientError>;

const settled = (attempt: Attempt): boolean =>
  Result.match(attempt, {
    onFailure: () => false,
    onSuccess: (answer) => !Arr.contains(TRANSIENT, answer.status),
  });

/** @hime5 plover.retry.last-retry-after */
const LAST_RETRY_AFTER = Duration.toMillis(Duration.fromInputUnsafe("10 minutes"));

const triedUntil = (
  lastAt: number,
  execute: Effect.Effect<Attempt>,
  tried: MutableRef.MutableRef<readonly Attempt[]>,
): Effect.Effect<Attempt> =>
  Clock.currentTimeMillis.pipe(
    Effect.flatMap((now) => {
      const last = tried.pipe(MutableRef.get, Arr.last);
      if (Option.isSome(last) && now > lastAt) {
        return Effect.succeed(last.value);
      }
      return execute.pipe(
        Effect.tap((attempt) => Effect.sync(() => MutableRef.update(tried, Arr.append(attempt)))),
      );
    }),
  );

const retried = (
  client: HttpClient.HttpClient,
  request: HttpClientRequest.HttpClientRequest,
  key: string,
): Effect.Effect<Answer> =>
  Effect.gen(function* attempted() {
    const tried = MutableRef.make<readonly Attempt[]>([]);
    const now = yield* Clock.currentTimeMillis;
    const execute = client.execute(request).pipe(Effect.result);
    const attempt = yield* triedUntil(now + LAST_RETRY_AFTER, execute, tried).pipe(
      Effect.repeat({
        until: settled,
        times: RETRIES,
        schedule: Schedule.exponential(FIRST_RETRY),
      }),
    );
    yield* retriedTimes(MutableRef.get(tried).length - FIRST_ATTEMPT, request.method);
    return yield* Effect.fromResult(attempt).pipe(Effect.mapError(lostOr(key)), Effect.orDie);
  });

/** @internal */
export const executed = (
  client: HttpClient.HttpClient,
  request: HttpClientRequest.HttpClientRequest,
  call: Readonly<{ key: string; reads: boolean }>,
): Effect.Effect<HttpClientResponse.HttpClientResponse> => {
  const { key, reads } = call;
  if (reads || Headers.has(request.headers, IDEMPOTENCY_KEY)) {
    return retried(client, request, key);
  }
  return client.execute(request).pipe(Effect.mapError(lostOr(key)), Effect.orDie);
};
