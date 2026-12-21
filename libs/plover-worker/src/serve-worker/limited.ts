import { CurrentClient, LOCAL_CLIENT } from "@r_masseater/plover-model/access.ts";
import type { Guarded } from "@r_masseater/plover-model/access.ts";
import { LimitExceeded } from "@r_masseater/plover-model/limit-errors.ts";
import { maxQueriesOf, rateLimitOf, timeoutOf } from "@r_masseater/plover-model/limits.ts";
import {
  Array as Arr,
  Clock,
  Duration,
  Effect,
  MutableHashMap,
  MutableRef,
  Option,
  pipe,
} from "effect";
import { CurrentTransformer } from "effect/sql/Statement";
import type { Transformer } from "effect/sql/Statement";

/** @hime5 plover.limited.window */
interface Window {
  readonly start: number;
  readonly count: number;
}

/** @hime5 plover.limited.windows */
const windows = MutableHashMap.empty<string, Window>();

/** @hime5 plover.limited.most-windows */
const MOST_WINDOWS = 10_000;

/** @hime5 plover.limited.millis-per-second */
const MILLIS_PER_SECOND = 1000;

/** @hime5 plover.limited.first */
const FIRST: Omit<Window, "start"> = { count: 1 };

const counted =
  (now: number, millis: number) =>
  (found: Option.Option<Window>): Window =>
    pipe(
      found,
      Option.filter(({ start }) => now - start < millis),
      Option.match({
        onNone: () => ({ ...FIRST, start: now }),
        onSome: ({ start, count }) => ({ start, count: count + FIRST.count }),
      }),
    );

const recorded = (slot: string, next: Window): Window => {
  if (windows.pipe(MutableHashMap.size) > MOST_WINDOWS) {
    MutableHashMap.clear(windows);
  }
  MutableHashMap.set(windows, slot, next);
  return next;
};

const admittedBy =
  (key: string, guard: Guarded) =>
  (client: string): Effect.Effect<void> =>
    Effect.gen(function* admit() {
      const { requests, window } = rateLimitOf(guard.limits ?? {});
      const millis = Duration.toMillis(Duration.fromInputUnsafe(window));
      const now = yield* Clock.currentTimeMillis;
      const slot = `${client} ${key}`;
      const next = recorded(slot, windows.pipe(MutableHashMap.get(slot), counted(now, millis)));
      const retryAfterSeconds = Math.ceil((next.start + millis - now) / MILLIS_PER_SECOND);
      const exceeded = LimitExceeded.make({ kind: "rate", retryAfterSeconds });
      return yield* exceeded.pipe(Effect.die, Effect.when(Effect.succeed(next.count > requests)));
    }).pipe(Effect.asVoid);

/** @internal */
export const rateLimited = (key: string, guard: Guarded): Effect.Effect<void> =>
  CurrentClient.pipe(
    Effect.flatMap((client) => {
      if (client === LOCAL_CLIENT) {
        return Effect.void;
      }
      return admittedBy(key, guard)(client);
    }),
  );

const isList = (value: unknown): value is readonly unknown[] => Arr.isArray(value);

const lengthOf = (value: unknown): Option.Option<number> =>
  pipe(
    Option.liftPredicate(value, isList),
    Option.map((items) => items.length),
  );

const exceeds =
  (value: unknown) =>
  (maxItems: number): boolean =>
    Option.exists(lengthOf(value), (items) => items > maxItems);

const boundedBy =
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

const queryBounded =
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

/** @internal */
export const limited =
  (guard: Guarded) =>
  <Value, Failure, Needs>(
    run: Effect.Effect<Value, Failure, Needs>,
  ): Effect.Effect<Value, Failure, Needs> =>
    run.pipe(
      queryBounded(guard),
      Effect.flatMap(boundedBy(guard)),
      Effect.timeoutOrElse({
        duration: timeoutOf(guard.limits ?? {}),
        orElse: () => Effect.die(LimitExceeded.make({ kind: "time" })),
      }),
    );
