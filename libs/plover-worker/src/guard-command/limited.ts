import type { Guarded } from "@r_masseater/plover-model/access";
import { LimitExceeded, maxQueriesOf } from "@r_masseater/plover-model/limits";
import type { Predicate, Duration } from "effect";
import { Array as Arr, Effect, MutableRef, Option, pipe } from "effect";
import { CurrentTransformer } from "effect/sql/Statement";
import type { Transformer } from "effect/sql/Statement";

const isList: Predicate.Refinement<unknown, readonly unknown[]> = (
  value,
): value is readonly unknown[] => Arr.isArray(value);

const lengthOf = (value: unknown): Option.Option<number> =>
  pipe(
    Option.liftPredicate(value, isList),
    Option.map((items) => items.length),
  );

const exceeds =
  (value: unknown) =>
  (maxItems: number): boolean =>
    Option.exists(lengthOf(value), (items) => items > maxItems);

const fitting =
  (guard: Guarded) =>
  <Value>(value: Value): Effect.Effect<Value> => {
    if (Option.exists(Option.fromUndefinedOr(guard.maxItems), exceeds(value))) {
      return Effect.die(LimitExceeded.make({ kind: "items" }));
    }
    return Effect.succeed(value);
  };

/** @hime5 plover.limited.query-count */
const QUERY_COUNT = "plover.queries";

/** @hime5 plover.limited.no-queries */
const NO_QUERIES = 0;

const countedQueries = (most: number): Transformer => {
  const seen = MutableRef.make(NO_QUERIES);
  return (statement) => {
    const count = MutableRef.incrementAndGet(seen);
    if (count > most) {
      return Effect.die(LimitExceeded.make({ kind: "queries" }));
    }
    return Effect.annotateCurrentSpan(QUERY_COUNT, count).pipe(Effect.as(statement));
  };
};

/** @internal */
export const queriesLimited =
  (guard: Guarded) =>
  <Value, Failure, Needs>(
    run: Effect.Effect<Value, Failure, Needs>,
  ): Effect.Effect<Value, Failure, Needs> =>
    Effect.suspend(() =>
      Effect.provideService(
        run,
        CurrentTransformer,
        countedQueries(maxQueriesOf(guard.limits ?? {})),
      ),
    );

/**
 * @hime5 plover.limited.out-of-time
 * @internal
 */
export const outOfTime = Effect.suspend(() => Effect.die(LimitExceeded.make({ kind: "time" })));

/** @internal */
export const within =
  (duration: Duration.Duration) =>
  <Value, Failure, Needs>(
    run: Effect.Effect<Value, Failure, Needs>,
  ): Effect.Effect<Value, Failure, Needs> =>
    Effect.timeoutOrElse(run, { duration, orElse: () => outOfTime });

/** @internal */
export const itemsLimited =
  (guard: Guarded) =>
  <Value, Failure, Needs>(
    run: Effect.Effect<Value, Failure, Needs>,
  ): Effect.Effect<Value, Failure, Needs> =>
    run.pipe(Effect.flatMap(fitting(guard)));
