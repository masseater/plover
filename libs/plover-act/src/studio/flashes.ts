import { MODES } from "@r_masseater/plover-theme/define-theme";
import type { ActClock } from "@r_masseater/plover-ui/act";
import { Array as Arr, Effect, Option, pipe } from "effect";

import { HALF, NONE, ONE, PAIR, indices, largest } from "#/arithmetic/index.ts";
import type { ActFailure } from "#/open-browser/index.ts";
import type { Problem } from "#/take/index.ts";

import { ask } from "./door.ts";
import { houseOf, shot, shownAt } from "./stand.ts";
import type { Staging } from "./stand.ts";

/** @hime5 plover.plover-act.studio.flashes.rate */
const RATE = 20;

/** @hime5 plover.plover-act.studio.flashes.limits */
const LIMITS = { step: 0.1, dark: 0.8, area: 0.25, most: 3 };

/** @hime5 plover.plover-act.studio.flashes.cell */
interface Cell {
  readonly light: number;
  readonly way: number;
  readonly turned: number;
}

const nextCell = ({ light, way }: Cell, now: number): Cell => {
  const step = now - light;
  if (Math.abs(step) >= LIMITS.step && Math.min(now, light) < LIMITS.dark) {
    const turned = Math.sign(step);
    return { light: now, way: turned, turned: turned * Number(turned !== way) };
  }
  if (Math.sign(step) === way) {
    return { light: now, way, turned: NONE };
  }
  return { light, way, turned: NONE };
};

const isTurn = (cells: readonly Cell[]): boolean => {
  const counts = pipe(
    [ONE, -ONE],
    Arr.map((way) =>
      pipe(
        cells,
        Arr.countBy(({ turned }) => turned === way),
      ),
    ),
  );
  return largest(counts) >= cells.length * LIMITS.area;
};

const turnsIn = (frames: readonly (readonly number[])[]): readonly number[] => {
  const [first = []] = frames;
  let cells: readonly Cell[] = pipe(
    first,
    Arr.map((light) => ({ light, way: NONE, turned: NONE })),
  );
  const turns: number[] = [];
  for (const [order, frame] of frames.entries()) {
    cells = Arr.zipWith(cells, frame, nextCell);
    if (isTurn(cells)) {
      turns.push(order);
    }
  }
  return turns;
};

/** @internal */
export const flashesIn = (frames: readonly (readonly number[])[], rate: number): number => {
  const turns = turnsIn(frames);
  const counts = pipe(
    turns,
    Arr.map((from) =>
      pipe(
        turns,
        Arr.countBy((turn) => turn >= from && turn < from + rate),
      ),
    ),
  );
  return largest(counts) * HALF;
};

const watchedFrames = <Frame>({ kind }: ActClock, frames: readonly Frame[]): readonly Frame[] => {
  if (kind !== "looped") {
    return frames;
  }
  const turns = Math.ceil((RATE * PAIR) / frames.length);
  return pipe(
    indices(turns),
    Arr.flatMap(() => frames),
  );
};

/** @internal */
export const flashProblems = (staging: Staging): Effect.Effect<readonly Problem[], ActFailure> =>
  Effect.gen(function* problems() {
    const [width, height] = houseOf(staging).watched;
    const page = yield* shownAt(staging)({ width, height, scheme: Arr.headNonEmpty(MODES) });
    const { clock } = staging.act;
    const count = Math.max(Math.round(clock.seconds * RATE), ONE);
    const frames = yield* Effect.forEach(
      indices(count + ONE),
      (frame) =>
        ask("seek")(page, frame / count).pipe(
          Effect.andThen(shot(page)),
          Effect.flatMap((png) => ask("light")(page, png)),
        ),
      { concurrency: 1 },
    );
    return pipe(
      flashesIn(watchedFrames(clock, frames), RATE),
      Option.liftPredicate((flashes) => flashes > LIMITS.most),
      Option.map((flashes) => ({
        part: "the whole screen",
        what: `flashes ${flashes} times within one second, and at most ${LIMITS.most} are allowed`,
      })),
      Option.toArray,
    );
  }).pipe(Effect.scoped);
