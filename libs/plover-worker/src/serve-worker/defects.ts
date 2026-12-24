import { AccessDenied } from "@r_masseater/plover-model/access.ts";
import { InternalLimitKinds, LimitExceeded } from "@r_masseater/plover-model/limit-errors.ts";
import { Array as Arr, Cause, Effect, Option, Schema, Stream, pipe } from "effect";

import { RepeatRefused } from "./repeat-refused.ts";

/**
 * @hime5 plover.defects.internal
 * @internal
 */
export const INTERNAL = "Internal server error";

const died = (cause: Cause.Cause<unknown>): Effect.Effect<never> =>
  Effect.logError("plover server implementation died", cause).pipe(
    Effect.andThen(Effect.die(INTERNAL)),
  );

/**
 * @hime5 plover.defects.refusal
 * @internal
 */
export type Refusal = AccessDenied | LimitExceeded | RepeatRefused;

const isInternalLimit = Schema.is(InternalLimitKinds);

const isRefusal = (defect: unknown): defect is Refusal =>
  Schema.is(AccessDenied)(defect) ||
  Schema.is(RepeatRefused)(defect) ||
  (Schema.is(LimitExceeded)(defect) && !isInternalLimit(defect.kind));

const refusalIn = (reason: Cause.Reason<unknown>): Option.Option<Refusal> =>
  pipe(
    Option.liftPredicate(reason, Cause.isDieReason),
    Option.map(({ defect }) => defect),
    Option.filter(isRefusal),
  );

/** @internal */
export const refusalOf = (cause: Cause.Cause<unknown>): Option.Option<Refusal> =>
  Arr.findFirst(cause.reasons, refusalIn);

const hidden = (cause: Cause.Cause<unknown>): boolean =>
  Cause.hasDies(cause) && cause.pipe(refusalOf, Option.isNone);

/** @internal */
export const hideDefects = <Value, Failure>(
  effect: Effect.Effect<Value, Failure>,
): Effect.Effect<Value, Failure> => Effect.catchCauseIf(effect, hidden, died);

const firstOf = <Value, Failure>(
  stream: Stream.Stream<Value, Failure>,
): Effect.Effect<Value, Failure> =>
  Stream.runHead(stream).pipe(
    Effect.flatMap(Option.match({ onNone: () => Effect.die(INTERNAL), onSome: Effect.succeed })),
  );

/** @internal */
export const asEffect = <Value, Failure>(
  result: Effect.Effect<Value, Failure> | Stream.Stream<Value, Failure>,
): Effect.Effect<Value, Failure> => {
  if (Stream.isStream(result)) {
    return firstOf(result);
  }
  return result;
};

/** @internal */
export const asStream = <Value, Failure>(
  result: Effect.Effect<Value, Failure> | Stream.Stream<Value, Failure>,
): Stream.Stream<Value, Failure> => {
  if (Stream.isStream(result)) {
    return result;
  }
  return Stream.fromEffect(result);
};

/** @internal */
export const streamDefects = <Failure>(
  cause: Cause.Cause<Failure>,
): Stream.Stream<never, Failure> => cause.pipe(Effect.failCause, hideDefects, Stream.fromEffect);
