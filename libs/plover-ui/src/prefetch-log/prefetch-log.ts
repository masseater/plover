import { MutableHashMap, Option, pipe } from "effect";

/** @hime5 plover.prefetch-log.window-ms */
const WINDOW_MS = 30_000;

/** @hime5 plover.prefetch-log.prefetched */
const prefetched = MutableHashMap.empty<string, number>();

/** @hime5 plover.prefetch-log.clock */
const CLOCK = { now: (): number => performance.now() };

/** @internal */
export const notePrefetch = (path: string): typeof prefetched =>
  MutableHashMap.set(prefetched, path, CLOCK.now());

/** @internal */
export const prefetchedBefore = (path: string, moment: number): boolean =>
  pipe(
    MutableHashMap.get(prefetched, path),
    Option.exists((at) => at <= moment && moment - at <= WINDOW_MS),
  );
