import { Array as Arr, Effect, pipe } from "effect";

import type { Seek, Theater } from "#/replay/theater/index.ts";
import type { Problem } from "#/take/index.ts";

/**
 * @hime5 plover.plover-act.replay.watched.sighting
 * @internal
 */
export interface Sighting {
  readonly problem: Problem;
  readonly isSeen: () => boolean;
}

/**
 * @hime5 plover.plover-act.replay.watched.watched
 * @internal
 */
export interface Watched {
  readonly theater: Theater;
  readonly problems: () => readonly Problem[];
}

/** @internal */
export const watched = (theater: Theater, sightings: readonly Sighting[]): Watched => {
  const met = new Set<Sighting>();
  const look = Effect.sync(() => {
    for (const sighting of sightings) {
      if (!met.has(sighting) && sighting.isSeen()) {
        met.add(sighting);
      }
    }
  });
  const problems = (): readonly Problem[] =>
    pipe(
      sightings,
      Arr.filter((sighting) => met.has(sighting)),
      Arr.map(({ problem }) => problem),
    );
  const seek: Seek = (part) => theater.seek(part).pipe(Effect.andThen(look));
  return { theater: { ...theater, seek }, problems };
};
