import type { Play } from "@r_masseater/plover-ui/act";
import { Effect, MutableRef, Option } from "effect";

import {
  LOWEST_ALLOWED,
  NO_AMOUNT,
  PLACE_STEP,
  MILLIS_PER_SECOND,
  START_INDEX,
  indices,
} from "#/arithmetic/index.ts";
import { STAGE } from "#/replay/stage.ts";

import { reelOf } from "./animations.ts";
import type { Reel } from "./animations.ts";
import { answered, installClock } from "./clock.ts";

/**
 * @hime5 plover.plover-act.replay.theater.script
 * @internal
 */
export interface Script {
  readonly markup: string;
  readonly seconds: number;
  readonly play: Option.Option<Play>;
}

/**
 * @internal
 * @hime5 plover.plover-act.src.replay.theater.seek
 */
export type Seek = (part: number) => Effect.Effect<void>;

/**
 * @hime5 plover.plover-act.replay.theater.theater
 * @internal
 */
export interface Theater {
  readonly stage: Element;
  readonly reel: Reel;
  readonly seek: Seek;
  readonly start: Effect.Effect<void>;
}

/** @hime5 plover.plover-act.src.replay.theater.fonts-loaded */
const fontsLoaded = Effect.asVoid(Effect.promise(() => document.fonts.ready));

/** @internal */
export const settled = Effect.fnUntraced(function* settled(stage: Element): Effect.fn.Return<void> {
  stage.getBoundingClientRect();
  yield* fontsLoaded;
  yield* Effect.forEach(
    stage.querySelectorAll("img"),
    (image) => Effect.promise(() => image.decode()),
    { concurrency: "unbounded", discard: true },
  );
});

/** @internal */
export const steady = (seek: Seek, steps: number): Seek => {
  const next = MutableRef.make(NO_AMOUNT);
  return (part) =>
    Effect.suspend(() => {
      const from = MutableRef.get(next);
      const until = Math.round(part * steps) + PLACE_STEP;
      MutableRef.set(next, Math.max(from, until));
      return Effect.forEach(
        indices(Math.max(until - from, LOWEST_ALLOWED)),
        (order) => seek((from + order) / steps),
        { concurrency: 1, discard: true },
      );
    });
};

/** @internal */
export const placed = (document: Document, markup: string): Element => {
  const { body } = new DOMParser().parseFromString(markup, "text/html");
  document.body.replaceChildren(...body.childNodes);
  return document.querySelector(STAGE) ?? document.body;
};

/** @internal */
export const theaterOf = Effect.fnUntraced(function* theater({
  markup,
  seconds,
  play,
}: Script): Effect.fn.Return<Theater> {
  const clock = yield* installClock;
  const stage = placed(document, markup);
  const reel = reelOf(stage, Option.isSome(play));
  const length = seconds * MILLIS_PER_SECOND;
  const seek: Seek = (part) => clock.advance(part * length, reel).pipe(Effect.andThen(fontsLoaded));
  const hold = (): void => {
    reel.seek(START_INDEX);
  };
  const begin = answered(() => {
    const root = stage.firstElementChild;
    if (root instanceof HTMLElement && Option.isSome(play)) {
      play.value(root, () => clock.now() / length);
    }
  }, hold);
  hold();
  return { stage, reel, seek, start: settled(stage).pipe(Effect.andThen(begin)) };
});
