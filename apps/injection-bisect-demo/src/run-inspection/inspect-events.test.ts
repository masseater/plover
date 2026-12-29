import { expect, it } from "@effect/vitest";
import { openRouterPerRequest } from "@r_masseater/injection-bisect";
import { Array as Arr, Effect, Fiber, Stream, pipe } from "effect";
import { TestClock } from "effect/testing";

import { inspectEvents } from "./inspect-events.ts";
import type { Judging } from "./inspect-events.ts";

/** @hime5 injection-bisect-demo.inspect-events.test.request */
const REQUEST = {
  text: "A sentence.",
  apiKey: "key",
  model: "model",
  format: "auto",
  unreadable: [],
};

/** @hime5 injection-bisect-demo.inspect-events.test.crashing */
const CRASHING: Judging = {
  openRouterPerRequest,
  withApiKey: () => () => Effect.sleep("3 seconds").pipe(Effect.andThen(Effect.die("crashed"))),
};

it.effect("an inspection that crashes reports when it crashed", () =>
  Effect.gen(function* crashed() {
    const running = yield* inspectEvents(REQUEST, CRASHING).pipe(
      Stream.runCollect,
      Effect.forkChild,
    );
    yield* TestClock.adjust("3 seconds");
    const events = yield* Fiber.join(running);

    expect(
      pipe(
        events,
        Arr.map(({ type, at }) => ({ type, at })),
      ),
    ).toStrictEqual([{ type: "failed", at: 3000 }]);
  }),
);
