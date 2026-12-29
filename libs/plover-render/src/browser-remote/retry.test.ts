import { Array as Arr, Effect, Exit, Fiber, MutableRef } from "effect";
import type { Duration } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import { TestClock } from "effect/testing";
import { expect, test } from "vite-plus/test";

import { IDEMPOTENCY_KEY, executed } from "./retry.ts";

/** @hime5 plover.retry.test.unavailable */
const UNAVAILABLE = 503;

/** @hime5 plover.retry.test.asked */
const asked = MutableRef.make<readonly string[]>([]);

/** @hime5 plover.retry.test.longer-than-every-retry */
const LONGER_THAN_EVERY_RETRY = "2 hours";

/** @hime5 plover.retry.test.command */
const COMMAND = HttpClientRequest.post("https://app.test/_api/add").pipe(
  HttpClientRequest.setHeader(IDEMPOTENCY_KEY, "one"),
);

const answeringAfter = (wait: Duration.Input): HttpClient.HttpClient =>
  HttpClient.make((request) => {
    const response = new Response("", { status: UNAVAILABLE });
    return Effect.sync(() => MutableRef.update(asked, Arr.append(request.url))).pipe(
      Effect.andThen(Effect.sleep(wait)),
      Effect.as(HttpClientResponse.fromWeb(request, response)),
    );
  });

const sent = (wait: Duration.Input): Effect.Effect<unknown> =>
  Effect.gen(function* sends() {
    MutableRef.set(asked, []);
    const answer = yield* executed(answeringAfter(wait), COMMAND, {
      key: "add",
      reads: false,
    }).pipe(Effect.exit, Effect.forkChild({ startImmediately: true }));
    yield* TestClock.adjust(LONGER_THAN_EVERY_RETRY);
    const exit = yield* Fiber.join(answer);
    return {
      asked: MutableRef.get(asked).length,
      status: Exit.match(exit, { onFailure: () => "lost", onSuccess: ({ status }) => status }),
    };
  });

test("a command is sent again while the server still knows its key, and no longer once that may be forgotten", () =>
  Effect.gen(function* sends() {
    const quick = yield* sent("0 seconds");
    const asleep = yield* sent("11 minutes");

    expect({ quick, asleep }).toStrictEqual({
      quick: { asked: 4, status: UNAVAILABLE },
      asleep: { asked: 1, status: UNAVAILABLE },
    });
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));
