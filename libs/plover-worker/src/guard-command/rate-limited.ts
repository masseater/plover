import { CurrentClient, LOCAL_CLIENT } from "@r_masseater/plover-model/access";
import type { Guarded } from "@r_masseater/plover-model/access";
import { LimitExceeded, rateLimitOf } from "@r_masseater/plover-model/limits";
import { Array as Arr, Clock, Duration, Effect, MutableHashMap, Option, Order, pipe } from "effect";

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

const byShare = Order.mapInput(Order.flip(Order.Number), ([, { share }]: HeldWindow) => share);

const forgetSpare = (now: number): Effect.Effect<void> =>
  Effect.sync(() => {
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
  });

const recorded = Effect.fnUntraced(function* recorded(slot: string, next: Window, now: number) {
  if (windows.pipe(MutableHashMap.size) > MOST_WINDOWS) {
    yield* forgetSpare(now);
  }
  MutableHashMap.set(windows, slot, next);
  return next;
});

const admittedBy = (key: string, guard: Guarded): ((client: string) => Effect.Effect<void>) =>
  Effect.fnUntraced(function* admit(client: string) {
    const { requests, window } = rateLimitOf(guard.limits ?? {});
    const millis = Duration.toMillis(Duration.fromInputUnsafe(window));
    const now = yield* Clock.currentTimeMillis;
    const slot = `${client} ${key}`;
    const rate = { requests, millis };
    const current = windows.pipe(MutableHashMap.get(slot), counted(now, rate));
    const next = yield* recorded(slot, current, now);
    const retryAfterSeconds = Math.ceil((next.until - now) / MILLIS_PER_SECOND);
    const exceeded = LimitExceeded.make({ kind: "rate", retryAfterSeconds });
    return yield* exceeded.pipe(Effect.die, Effect.when(Effect.succeed(next.count > requests)));
  }, Effect.asVoid);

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
