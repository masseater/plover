import { Effect, MutableRef, Option, Schema } from "effect";

import { D1Binding, workerEnv } from "#/worker-env/index.ts";

import { d1Marks } from "./d1-marks.ts";
import type { Marks } from "./marks.ts";
import { memoryMarks } from "./memory-marks.ts";

/** @hime5 plover.run-marks.state */
const State = Schema.Struct({ PLOVER_STATE: D1Binding });

const decodeState = Schema.decodeUnknownOption(State);

/** @hime5 plover.run-marks.in-memory */
const inMemory = memoryMarks();

/** @hime5 plover.run-marks.warned */
const warned = MutableRef.make(false);

/** @hime5 plover.run-marks.no-state */
const NO_STATE =
  "This Worker has no PLOVER_STATE database, so another isolate does not know which commands and webhooks this one ran. Deploy it with website() from @r_masseater/plover/stack.";

const remembered: Effect.Effect<Marks> = Effect.logWarning(NO_STATE).pipe(
  Effect.when(Effect.sync(() => !MutableRef.getAndSet(warned, true))),
  Effect.as(inMemory),
);

/**
 * @hime5 plover.run-marks.current-marks
 * @internal
 */
export const currentMarks: Effect.Effect<Marks> = Effect.suspend(() =>
  Option.match(decodeState(workerEnv()), {
    onNone: () => remembered,
    onSome: ({ PLOVER_STATE }) => Effect.succeed(d1Marks(PLOVER_STATE)),
  }),
);
