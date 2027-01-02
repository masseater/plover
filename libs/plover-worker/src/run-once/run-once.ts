import { Clock, Duration, Effect, Option } from "effect";
import type { Exit } from "effect";

import { detached } from "./detached.ts";
import type { Claimed, Mark, Marks, MarksLost } from "./marks.ts";
import { currentMarks } from "./run-marks.ts";

/** @internal */
export interface Once<Value, Failure> {
  readonly mark: Mark;
  readonly lease: Duration.Duration;
  readonly keep: Duration.Duration;
  readonly recordOf: (exit: Exit.Exit<Value, Failure>) => Effect.Effect<Option.Option<string>>;
}

/** @internal */
export type Turn<Value, Failure> =
  | Exclude<Claimed, { readonly status: "mine" }>
  | Readonly<{ status: "started"; answer: Effect.Effect<Value, Failure> }>;

/** @hime5 plover.run-once.unrecorded */
const UNRECORDED = "plover could not record what it ran, so a repeat of it gets no answer";

const recorded =
  <Value, Failure>(marks: Marks, { mark, keep }: Once<Value, Failure>) =>
  (record: Option.Option<string>): Effect.Effect<void, MarksLost> =>
    Option.match(record, {
      onNone: () => marks.release(mark),
      onSome: (text) =>
        Clock.currentTimeMillis.pipe(
          Effect.flatMap((now) => marks.finish(mark, text, now + Duration.toMillis(keep))),
        ),
    });

const settled =
  <Value, Failure>(marks: Marks, once: Once<Value, Failure>) =>
  (exit: Exit.Exit<Value, Failure>): Effect.Effect<void> =>
    once.recordOf(exit).pipe(
      Effect.flatMap(recorded(marks, once)),
      Effect.catchCause((cause) => Effect.logError(UNRECORDED, cause)),
    );

/** @internal */
export const runOnce = <Value, Failure>(
  once: Once<Value, Failure>,
): (<Needs>(
  run: Effect.Effect<Value, Failure, Needs>,
) => Effect.Effect<Turn<Value, Failure>, MarksLost, Needs>) =>
  Effect.fnUntraced(
    function* claimed<Needs>(
      run: Effect.Effect<Value, Failure, Needs>,
    ): Effect.fn.Return<Turn<Value, Failure>, MarksLost, Needs> {
      const marks = yield* currentMarks;
      const now = yield* Clock.currentTimeMillis;
      const until = now + Duration.toMillis(once.lease);
      const found = yield* marks.claim(once.mark, { now, until });
      if (found.status !== "mine") {
        return found;
      }
      const answer = yield* detached(run, settled(marks, once));
      return { status: "started", answer } as const;
    },
    (effect) => Effect.uninterruptible(effect),
  );
