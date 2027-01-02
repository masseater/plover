import { Number as Num, Schema, pipe } from "effect";

import { HALVES, LOWEST_ALLOWED, PLACE_STEP, SINGLE_UNIT, START_INDEX } from "#/numbers.ts";

/** @hime5 dorvelin.carousel.track */
export interface Track {
  readonly count: number;
  readonly shown: number;
  readonly loop: boolean;
}

/** @internal */
export const lastIndex = ({ count, shown, loop }: Track): number => {
  if (loop) {
    return Math.max(count - PLACE_STEP, LOWEST_ALLOWED);
  }
  return Math.max(count - shown, LOWEST_ALLOWED);
};

/** @internal */
export const reachedIndex = (track: Track, index: number): number => {
  const last = lastIndex(track);
  if (!track.loop) {
    return pipe(index, Num.clamp({ minimum: LOWEST_ALLOWED, maximum: last }));
  }
  const count = Math.max(track.count, SINGLE_UNIT);
  return ((index % count) + count) % count;
};

/** @internal */
export const slidePlace = (track: Track, index: number, slide: number): number => {
  const place = slide - index;
  if (!track.loop) {
    return place;
  }
  const { count, shown } = track;
  const ahead = ((place % count) + count) % count;
  if (ahead > (count + shown - PLACE_STEP) / HALVES) {
    return ahead - count;
  }
  return ahead;
};

/** @internal */
export const isShown = (track: Track, place: number): boolean =>
  place >= START_INDEX && place < track.shown;

/**
 * @hime5 dorvelin.carousel.drag
 * @internal
 */
export const Pushed = Schema.Struct({
  slides: Schema.Finite,
  velocity: Schema.Finite,
  settled: Schema.Boolean,
});

/** @hime5 dorvelin.carousel.throw-seconds */
const THROW_SECONDS = 0.2;

/** @internal */
export const thrownBy = (
  { slides, velocity }: typeof Pushed.Type,
  { shown }: Pick<Track, "shown">,
): number => {
  const most = Math.max(Math.ceil(Math.abs(slides)), shown);
  const thrown = Math.round(slides + velocity * THROW_SECONDS);
  return -pipe(thrown, Num.clamp({ minimum: -most, maximum: most }));
};
