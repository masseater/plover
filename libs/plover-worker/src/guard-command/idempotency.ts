import type { Principal } from "@r_masseater/plover-model/access";
import { actorOf } from "@r_masseater/plover-model/compliance";
import { LONGEST_COMMAND } from "@r_masseater/plover-model/limits";
import { Clock, Duration, Effect, Option, Schedule } from "effect";

import { detached, markOf, runOnce } from "#/run-once/index.ts";
import type { Turn } from "#/run-once/index.ts";

import { argsDigest, recordedAs, repeated, unmarked } from "./command-record.ts";
import type { CommandService } from "./command-record.ts";
import { outOfTime, within } from "./limited.ts";
import { SentCommand } from "./sent-command.ts";
import type { Sent } from "./sent-command.ts";

/** @hime5 plover.idempotency.keep-hours */
const KEEP_HOURS = 1;

/** @hime5 plover.idempotency.keep */
const KEEP = Duration.hours(KEEP_HOURS);

/** @hime5 plover.idempotency.first-wait */
const FIRST_WAIT = "50 millis";

/** @hime5 plover.idempotency.longest-wait */
const LONGEST_WAIT = "1 second";

/** @hime5 plover.idempotency.ask-again */
const ASK_AGAIN = Schedule.min([Schedule.exponential(FIRST_WAIT), Schedule.spaced(LONGEST_WAIT)]);

/** @hime5 plover.idempotency.recording-seconds */
const RECORDING_SECONDS = 5;

/** @hime5 plover.idempotency.given-up */
const GIVEN_UP = Duration.sum(LONGEST_COMMAND, Duration.seconds(RECORDING_SECONDS));

/** @internal */
export interface Command<Value, Failure> {
  readonly service: CommandService<Value, Failure>;
  readonly args: unknown;
  readonly patience: Duration.Duration;
  readonly principal: Option.Option<Principal>;
}

const mayStillEnd = <Value, Failure>(turn: Turn<Value, Failure>): Effect.Effect<boolean> => {
  if (turn.status !== "running") {
    return Effect.succeed(false);
  }
  const startedAt = turn.until - Duration.toMillis(KEEP);
  return Clock.currentTimeMillis.pipe(
    Effect.map((now) => now < startedAt + Duration.toMillis(GIVEN_UP)),
  );
};

const answered =
  <Value, Failure>({ service, patience }: Command<Value, Failure>, digest: string) =>
  (turn: Turn<Value, Failure>): Effect.Effect<Value, Failure> => {
    if (turn.status === "started") {
      return within(patience)(turn.answer);
    }
    if (turn.status === "running") {
      return outOfTime;
    }
    return repeated(service, digest)(turn.record);
  };

const keyed = <Value, Failure>(
  command: Command<Value, Failure>,
  run: Effect.Effect<Value, Failure>,
): ((key: string) => Effect.Effect<Value, Failure>) =>
  Effect.fnUntraced(function* once(key: string): Effect.fn.Return<Value, Failure> {
    const { service, args, principal } = command;
    const mark = yield* markOf("command", [actorOf(principal), service.key, key]);
    const digest = yield* argsDigest(service, args);
    const turn = yield* run.pipe(
      runOnce({ mark, lease: KEEP, keep: KEEP, recordOf: recordedAs(service, digest) }),
      Effect.repeat({ while: mayStillEnd, schedule: ASK_AGAIN }),
      Effect.catchTag("MarksLost", unmarked),
    );
    yield* Effect.annotateCurrentSpan("plover.command.turn", turn.status);
    return yield* answered(command, digest)(turn);
  });

const unkept = (): Effect.Effect<void> => Effect.void;

const unkeyed =
  <Value, Failure>({ patience }: Command<Value, Failure>, run: Effect.Effect<Value, Failure>) =>
  (): Effect.Effect<Value, Failure> =>
    detached(run, unkept).pipe(Effect.flatMap(within(patience)));

const sentOnce =
  <Value, Failure>(command: Command<Value, Failure>, run: Effect.Effect<Value, Failure>) =>
  ({ key }: Sent): Effect.Effect<Value, Failure> => {
    const lasting = within(LONGEST_COMMAND)(run);
    return Option.match(key, {
      onNone: unkeyed(command, lasting),
      onSome: keyed(command, lasting),
    });
  };

/** @internal */
export const idempotent =
  <Value, Failure>(command: Command<Value, Failure>) =>
  (run: Effect.Effect<Value, Failure>): Effect.Effect<Value, Failure> => {
    const onNone = (): Effect.Effect<Value, Failure> => within(command.patience)(run);
    const onSome = sentOnce(command, run);
    return SentCommand.pipe(Effect.flatMap(Option.match({ onNone, onSome })));
  };
