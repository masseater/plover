import { Cause, Effect, Option, Stream } from "effect";

/**
 * @hime5 plover.defects.internal
 * @internal
 */
export const INTERNAL = "Internal server error";

const died = (cause: Cause.Cause<unknown>): Effect.Effect<never> =>
  Effect.logError("plover server implementation died", cause).pipe(
    Effect.andThen(Effect.die(INTERNAL)),
  );

/** @internal */
export const hideDefects = <Value, Failure>(
  effect: Effect.Effect<Value, Failure>,
): Effect.Effect<Value, Failure> => Effect.catchCauseIf(effect, Cause.hasDies, died);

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
