import type { PageChunk } from "@r_masseater/plover-model/app-definition";
import { Effect, Stream } from "effect";

/**
 * @hime5 plover.arrival.once
 * @internal
 */
export const ONCE = 1;

/** @hime5 plover.arrival.back-online */
const backOnline = Stream.suspend(() => Stream.fromEventListener(globalThis, "online")).pipe(
  Stream.take(ONCE),
  Stream.runDrain,
);

/**
 * @hime5 plover.arrival.reloaded
 * @internal
 */
export const reloaded: Effect.Effect<void> = Effect.sync(() => {
  globalThis.location.reload();
}).pipe(Effect.andThen(Effect.never));

/** @internal */
export const arrivedOrReloaded = Effect.fnUntraced(function* arrivedOrReloaded({
  arrive,
}: PageChunk): Effect.fn.Return<void> {
  const arrived = yield* arrive;
  if (!arrived && globalThis.navigator.onLine) {
    yield* reloaded;
  }
});

/** @internal */
export const arrivedAtLast = Effect.fnUntraced(function* waiting(
  chunk: PageChunk,
): Effect.fn.Return<void> {
  yield* arrivedOrReloaded(chunk);
  if (!chunk.arrived()) {
    yield* backOnline;
    yield* arrivedAtLast(chunk);
  }
});
