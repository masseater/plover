import { CurrentClient, LOCAL_CLIENT } from "@r_masseater/plover-model/access.ts";
import type { Guarded } from "@r_masseater/plover-model/access.ts";
import { LimitExceeded } from "@r_masseater/plover-model/limit-errors.ts";
import { maxQueriesOf, rateLimitOf } from "@r_masseater/plover-model/limits.ts";
import {
  Array as Arr,
  Clock,
  Duration,
  Effect,
  MutableHashMap,
  MutableRef,
  Option,
  Order,
  pipe,
} from "effect";
import { CurrentTransformer } from "effect/sql/Statement";
import type { Transformer } from "effect/sql/Statement";

/** @hime5 plover.limited.window */
interface Window {
  readonly count: number;
  readonly until: number;
  readonly share: number;
}

/** @hime5 plover.limited.windows */
const windows = MutableHashMap.empty<string, Window>();

/** @hime5 plover.limited.most-windows */
const MOST_WINDOWS = 10_000;

/** @hime5 plover.limited.kept-windows */
const KEPT_WINDOWS = 7500;

/** @hime5 plover.limited.millis-per-second */
const MILLIS_PER_SECOND = 1000;

/** @hime5 plover.limited.none-counted */
const NONE_COUNTED = 0;

/** @hime5 plover.limited.one-call */
const ONE_CALL = 1;

/** @hime5 plover.limited.rate */
type Rate = Readonly<{ requests: number; millis: number }>;

const counted =
  (now: number, { requests, millis }: Rate) =>
  (found: Option.Option<Window>): Window => {
    const { count, until } = pipe(
      found,
      Option.filter((window) => now < window.until),
      Option.getOrElse(() => ({ count: NONE_COUNTED, until: now + millis })),
    );
    const next = count + ONE_CALL;
    return { count: next, until, share: next / requests };
  };

/** @hime5 plover.limited.held-window */
type HeldWindow = readonly [string, Window];

/** @hime5 plover.limited.by-share */
const byShare = Order.mapInput(Order.flip(Order.Number), ([, { share }]: HeldWindow) => share);

const forgetSpare = (now: number): void => {
  const held = pipe(
    Arr.fromIterable(windows),
    Arr.filter(([, { until }]) => now < until),
    Arr.sortBy(byShare),
    Arr.take(KEPT_WINDOWS),
  );
  MutableHashMap.clear(windows);
  for (const [slot, window] of held) {
    MutableHashMap.set(windows, slot, window);
  }
};

const recorded = (slot: string, next: Window, now: number): Window => {
  if (windows.pipe(MutableHashMap.size) > MOST_WINDOWS) {
    forgetSpare(now);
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
      const rate = { requests, millis };
      const next = recorded(slot, windows.pipe(MutableHashMap.get(slot), counted(now, rate)), now);
      const retryAfterSeconds = Math.ceil((next.until - now) / MILLIS_PER_SECOND);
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
