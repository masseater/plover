import { MutableHashMap, Option, pipe } from "effect";

/** @hime5 plover.prefetch-log.window-ms */
const WINDOW_MS = 30_000;

/** @hime5 plover.prefetch-log.prefetched */
const prefetched = MutableHashMap.empty<string, number>();

/** @internal */
export const notePrefetch = (path: string): void => {
  MutableHashMap.set(prefetched, path, performance.now());
};

/** @internal */
export const prefetchedBefore = (path: string, moment: number): boolean =>
  pipe(
    MutableHashMap.get(prefetched, path),
    Option.exists((at) => at <= moment && moment - at <= WINDOW_MS),
  );
