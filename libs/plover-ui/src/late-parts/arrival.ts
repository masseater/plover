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

const isOnline = (): boolean => globalThis.navigator.onLine;

/**
 * @hime5 plover.arrival.reloaded
 * @internal
 */
export const reloaded: Effect.Effect<void> = Effect.sync(() => {
  globalThis.location.reload();
}).pipe(Effect.andThen(Effect.never));

/** @internal */
export const arrivedOrReloaded = ({ arrive }: PageChunk): Effect.Effect<void> =>
  Effect.gen(function* arriving() {
    const arrived = yield* arrive;
    if (!arrived && isOnline()) {
      yield* reloaded;
    }
  });

/** @internal */
export const arrivedAtLast = (chunk: PageChunk): Effect.Effect<void> =>
  Effect.gen(function* waiting() {
    yield* arrivedOrReloaded(chunk);
    if (!chunk.arrived()) {
      yield* backOnline;
      yield* arrivedAtLast(chunk);
    }
  });
