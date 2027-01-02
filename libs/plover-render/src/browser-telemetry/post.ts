import { Array as Arr, Effect, MutableRef, Number as Num, Schedule, pipe } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";

import type { Post } from "./sender.ts";

/** @hime5 plover.post.keepalive-budget-bytes */
const KEEPALIVE_BUDGET_BYTES = 61_440;

/** @hime5 plover.post.keepalive-requests */
const KEEPALIVE_REQUESTS = 9;

/** @hime5 plover.post.retries */
const RETRIES = {
  times: 4,
  schedule: Schedule.exponential("1 second"),
  while: HttpClient.isTransientError,
};

/** @hime5 plover.post.held */
const held = MutableRef.make<readonly number[]>([]);

const isAffordable = (bytes: number): boolean => {
  const pending = MutableRef.get(held);
  return (
    pending.length < KEEPALIVE_REQUESTS && Num.sumAll(pending) + bytes <= KEEPALIVE_BUDGET_BYTES
  );
};

const released = (bytes: number): Effect.Effect<void> =>
  Effect.sync(() => {
    MutableRef.update(held, (pending) => {
      const at = pending.indexOf(bytes);
      return pipe(
        pending,
        Arr.filter((_held, index) => index !== at),
      );
    });
  });

const budgeted = <Success, Failure, Services>(
  bytes: number,
  sent: Effect.Effect<Success, Failure, Services>,
): Effect.Effect<Success, Failure, Services> =>
  Effect.suspend(() => {
    if (!isAffordable(bytes)) {
      return sent;
    }
    MutableRef.update(held, Arr.append(bytes));
    return sent.pipe(
      Effect.provideService(FetchHttpClient.RequestInit, { keepalive: true }),
      Effect.ensuring(released(bytes)),
    );
  });

/** @internal */
export const postTo =
  (url: string, client: HttpClient.HttpClient): Post =>
  (body) =>
    Effect.suspend(() => {
      const request = HttpClientRequest.post(url).pipe(
        HttpClientRequest.bodyText(body, "application/json"),
      );
      const { byteLength } = new TextEncoder().encode(body);
      const drained = HttpClient.filterStatusOk(client)
        .execute(request)
        .pipe(Effect.flatMap((response) => response.text));
      return budgeted(byteLength, drained).pipe(
        Effect.retry(RETRIES),
        Effect.withTracerEnabled(false),
        Effect.ignore({ log: "Debug" }),
      );
    });
