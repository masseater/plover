import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { painted } from "#/studio/distill-act/paints/index.ts";
import { viewsOf } from "#/studio/distill-act/plan-act/index.ts";
import type { View } from "#/studio/distill-act/plan-act/index.ts";

import { SNAPPED_LENGTH, lengthsText } from "./lengths.ts";
import { across, rule } from "./lines.ts";
import type { Draft, Line } from "./lines.ts";
import {
  changeProblems,
  foreignProblems,
  isEverywhere,
  lookOf,
  lookShared,
  looksIn,
} from "./subject.ts";
import type { Subject } from "./subject.ts";

/** @hime5 plover.plover-act.border-lines.sides */
const SIDES: Readonly<Record<string, string>> = {
  top: "border-block-start",
  right: "border-inline-end",
  bottom: "border-block-end",
  left: "border-inline-start",
};

/** @hime5 plover.plover-act.border-lines.line-names */
interface LineNames {
  readonly shipped: string;
  readonly width: string;
  readonly style: string;
  readonly color: string;
}

const isUndrawn =
  ({ width, style }: LineNames) =>
  (view: View): boolean =>
    lookOf(width)(view) === "0px" || lookOf(style)(view) === "none";

const lineMade =
  (subject: Subject, names: LineNames) =>
  (views: readonly View[]): Option.Option<readonly Draft[]> => {
    const { shipped, width, style, color } = names;
    const { palette } = subject.plan;
    if (pipe(views, Arr.every(isUndrawn(names)))) {
      return Option.some([rule({ [shipped]: "0" })]);
    }
    const widths = pipe(views, Arr.map(lookOf(width)));
    return Option.gen(function* made() {
      const size = yield* lengthsText(views, widths, SNAPPED_LENGTH);
      const drawn = yield* lookShared(views, style);
      const paint = yield* lookShared(views, color);
      return [rule({ [shipped]: `${size} ${drawn} ${painted(palette)(paint)}` })];
    });
  };

const drawnLine =
  (subject: Subject) =>
  (names: LineNames): readonly Line[] => {
    const { plan, part } = subject;
    const { width, style, color } = names;
    if (pipe(viewsOf(plan, plan, part), Arr.every(isUndrawn(names)))) {
      return changeProblems(subject, [width, style]);
    }
    return [
      ...changeProblems(subject, [width, style, color]),
      ...foreignProblems(subject, color),
      ...across(
        plan,
        part,
      )({
        what: `Its ${width}, ${style} or ${color} follows no rule of the screen size`,
        make: lineMade(subject, names),
      }),
    ];
  };

/** @hime5 plover.plover-act.border-lines.outline */
const OUTLINE: LineNames = {
  shipped: "outline",
  width: "outline-width",
  style: "outline-style",
  color: "outline-color",
};

/** @hime5 plover.plover-act.border-lines.outline-offset */
const OFFSET = "outline-offset";

const offsetLines = (subject: Subject): readonly Line[] => {
  const { plan, part } = subject;
  if (pipe(viewsOf(plan, plan, part), Arr.every(isUndrawn(OUTLINE)))) {
    return [];
  }
  const moving = changeProblems(subject, [OFFSET]);
  if (isEverywhere(subject, OFFSET, "0px")) {
    return moving;
  }
  return [
    ...moving,
    ...across(
      plan,
      part,
    )({
      what: `Its ${OFFSET} follows no rule of the screen size`,
      make: (views) =>
        pipe(
          lengthsText(views, looksIn(views, OFFSET), SNAPPED_LENGTH),
          Option.map((text) => [rule({ [OFFSET]: text })]),
        ),
    }),
  ];
};

/** @hime5 plover.plover-act.border-lines.box-line-names */
const BOX_LINES: readonly LineNames[] = [
  ...pipe(
    Rec.toEntries(SIDES),
    Arr.map(([side, shipped]) => ({
      shipped,
      width: `border-${side}-width`,
      style: `border-${side}-style`,
      color: `border-${side}-color`,
    })),
  ),
  OUTLINE,
];

/** @internal */
export const borderLines = (subject: Subject): readonly Line[] => [
  ...pipe(BOX_LINES, Arr.flatMap(drawnLine(subject))),
  ...offsetLines(subject),
];
