import { Array as Arr, Cause, Exit, Schema, pipe } from "effect";

import { LimitExceeded } from "#/limits/index.ts";

const bare = <Failure>(reason: Cause.Reason<Failure>): Cause.Reason<Failure> => {
  if (Cause.isFailReason(reason)) {
    return Cause.makeFailReason(reason.error);
  }
  if (Cause.isDieReason(reason)) {
    return Cause.makeDieReason(reason.defect);
  }
  return Cause.makeInterruptReason(reason.fiberId);
};

/** @internal */
export const unstacked = <Value, Failure>(
  exit: Exit.Exit<Value, Failure>,
): Exit.Exit<Value, Failure> =>
  Exit.match(exit, {
    onSuccess: Exit.succeed,
    onFailure: ({ reasons }) => pipe(reasons, Arr.map(bare), Cause.fromReasons, Exit.failCause),
  });

/**
 * @hime5 plover.unstacked.double.out-of-time
 * @internal
 */
export const OUT_OF_TIME = Exit.die(LimitExceeded.make({ kind: "time" }));

/**
 * @hime5 plover.unstacked.double.body-too-large
 * @internal
 */
export const BODY_TOO_LARGE = LimitExceeded.make({ kind: "body" });

/** @internal */
export const isLimitHit = Schema.is(LimitExceeded);
