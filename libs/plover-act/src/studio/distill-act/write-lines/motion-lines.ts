import { Array as Arr, Option, pipe } from "effect";

import {
  LOWEST_ALLOWED,
  MIDWAY,
  PERCENT,
  PLACE_STEP,
  SINGLE_UNIT,
  START_INDEX,
  at,
  nice,
} from "#/arithmetic/index.ts";
import { fit } from "#/studio/distill-act/fit-terms/index.ts";
import { column, screenBases } from "#/studio/distill-act/plan-act/index.ts";
import type { View } from "#/studio/distill-act/plan-act/index.ts";
import type { Motion } from "#/take/index.ts";

import { alike, animated, rowOf, scaled } from "./animate.ts";
import type { Series } from "./keys.ts";
import { across, rule } from "./lines.ts";
import type { Attempt, Draft, Line } from "./lines.ts";
import type { Subject } from "./subject.ts";

/** @hime5 plover.plover-act.motion-lines.finest */
const FINEST = { shift: 0.8, turn: 0.12, size: 0.003, share: 0.004 } as const;

/** @hime5 plover.plover-act.motion-lines.shift-tolerance */
const SHIFT_TOLERANCE = 0.9;

/** @hime5 plover.plover-act.motion-lines.full-turn */
const TURN = { full: 360, half: 180 } as const;

const unwrapped = (row: readonly number[]): readonly number[] => {
  const kept: number[] = [];
  let turns = 0;
  for (const [place, angle] of row.entries()) {
    const jump = angle - at(row, Math.max(place - PLACE_STEP, LOWEST_ALLOWED));
    if (Math.abs(jump) > TURN.half) {
      turns -= Math.sign(jump) * TURN.full;
    }
    kept.push(angle + turns);
  }
  return kept;
};

const shifts = (last: number): Attempt => ({
  what: "It moves by a distance that follows no rule of the screen size",
  make: (views): Option.Option<readonly Draft[]> => {
    const rows = (read: (motion: Motion) => readonly number[]): Series =>
      pipe(
        views,
        Arr.map(({ shot }) => scaled(FINEST.shift)(read(shot.motion))),
      );
    const series = [...rows(({ inline }) => inline), ...rows(({ block }) => block)];
    const fitted = (
      values: readonly number[],
      own: (view: View) => number,
    ): Option.Option<string> =>
      fit({
        values: pipe(
          values,
          Arr.map((value) => value * FINEST.shift),
        ),
        bases: { ...screenBases(views), own: column(views, (view) => own(view) / PERCENT) },
        tolerance: SHIFT_TOLERANCE,
        limits: false,
      });
    return animated({ prop: "translate", rest: "0px 0px" }, { series, last }, ({ values }) => {
      const [inline, block] = pipe(values, Arr.splitAt(views.length));
      return pipe(
        Option.all([
          fitted(inline, ({ box }) => box.width),
          fitted(block, ({ box }) => box.height),
        ]),
        Option.map(Arr.join(" ")),
      );
    });
  },
});

const turns = (last: number): Attempt =>
  alike(
    { prop: "rotate", rest: "0deg", what: "It turns differently on different screen sizes" },
    last,
    {
      read: ({ shot }) => [scaled(FINEST.turn)(unwrapped(shot.motion.turn))],
      write: ({ values }) => Option.some(`${nice(at(values, START_INDEX) * FINEST.turn)}deg`),
    },
  );

const scales = (last: number): Attempt =>
  alike(
    { prop: "scale", rest: "1", what: "It grows differently on different screen sizes" },
    last,
    {
      read: ({ shot }) => [
        scaled(FINEST.size)(shot.motion.across),
        scaled(FINEST.size)(shot.motion.down),
      ],
      write: ({ values }) =>
        Option.some(
          pipe(
            values,
            Arr.map((value) => String(nice(value * FINEST.size))),
            Arr.dedupe,
            Arr.join(" "),
          ),
        ),
    },
  );

const fades = (last: number): Attempt =>
  alike(
    { prop: "opacity", rest: "1", what: "It fades differently on different screen sizes" },
    last,
    {
      read: (view) => [
        pipe(
          rowOf(view, "opacity", last),
          Arr.map((value) => Number(value) / FINEST.share),
        ),
      ],
      write: ({ values }) => Option.some(`${nice(at(values, START_INDEX) * FINEST.share)}`),
    },
  );

/** @hime5 plover.plover-act.motion-lines.middle */
const MIDDLE = "50% 50%";

/** @hime5 plover.plover-act.motion-lines.origin-gap */
const ORIGIN_GAP = 0.01;

/** @hime5 plover.plover-act.motion-lines.pivot */
const PIVOT: Attempt = {
  what: "Its transform-origin differs between screens in a way no size explains",
  make: (views) => {
    const [first = [MIDWAY, MIDWAY]] = pipe(
      views,
      Arr.map(({ shot }) => shot.origin),
    );
    const [inline, block] = first;
    const same = pipe(
      views,
      Arr.every(
        ({ shot: { origin } }) =>
          Math.hypot(at(origin, START_INDEX) - inline, at(origin, SINGLE_UNIT) - block) <
          ORIGIN_GAP,
      ),
    );
    const text = `${nice(inline * PERCENT)}% ${nice(block * PERCENT)}%`;
    return pipe(
      Option.liftPredicate(text, () => same),
      Option.map((found) =>
        pipe(
          [rule({ "transform-origin": found })],
          Arr.filter(() => found !== MIDDLE),
        ),
      ),
    );
  },
};

const isTurning = (line: Line): boolean =>
  (line.kind === "track" && (line.prop === "rotate" || line.prop === "scale")) ||
  (line.kind === "rule" && ("rotate" in line.props || "scale" in line.props));

/** @internal */
export const motionLines = ({ plan, part }: Subject): readonly Line[] => {
  const { last } = plan;
  const put = across(plan, part);
  const moves = pipe([shifts(last), turns(last), scales(last), fades(last)], Arr.flatMap(put));
  const turning = pipe(moves, Arr.some(isTurning));
  if (turning) {
    return [...moves, ...put(PIVOT)];
  }
  return moves;
};
