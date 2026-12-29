import type { Play } from "@r_masseater/plover-ui/act";
import { Effect, MutableRef, Option } from "effect";

import { NONE, ONE, SECOND, indices } from "#/arithmetic/index.ts";

import { reelOf } from "./animations.ts";
import type { Reel } from "./animations.ts";
import { installClock } from "./clock.ts";
import { STAGE } from "./stage.ts";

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
export const settled = (stage: Element): Effect.Effect<void> =>
  Effect.gen(function* loaded() {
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
  const next = MutableRef.make(NONE);
  return (part) =>
    Effect.suspend(() => {
      const from = MutableRef.get(next);
      const until = Math.round(part * steps) + ONE;
      MutableRef.set(next, Math.max(from, until));
      return Effect.forEach(
        indices(Math.max(until - from, NONE)),
        (order) => seek((from + order) / steps),
        { concurrency: 1, discard: true },
      );
    });
};

/** @internal */
export const placed = (markup: string): Element => {
  const { body } = new DOMParser().parseFromString(markup, "text/html");
  document.body.replaceChildren(...body.childNodes);
  return document.querySelector(STAGE) ?? document.body;
};

/** @internal */
export const theaterOf = ({ markup, seconds, play }: Script): Theater => {
  const clock = installClock();
  const stage = placed(markup);
  const reel = reelOf(stage);
  const length = seconds * SECOND;
  const seek: Seek = (part) =>
    Effect.gen(function* moved() {
      reel.seek(part * length);
      yield* clock.advance(part * length);
      reel.seek(part * length);
      yield* fontsLoaded;
    });
  const begin = Effect.sync(() => {
    const root = stage.firstElementChild;
    if (root instanceof HTMLElement && Option.isSome(play)) {
      play.value(root, () => clock.now() / length);
    }
    reel.seek(NONE);
  });
  reel.seek(NONE);
  return { stage, reel, seek, start: settled(stage).pipe(Effect.andThen(begin)) };
};
