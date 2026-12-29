import { Array as Arr, Option, pipe } from "effect";

import { ONE } from "#/arithmetic/index.ts";
import { painted } from "#/paints/index.ts";
import { UNDERLINED_BY, UNDERLINE_SOURCES, lookIn, viewsOf } from "#/plan-act/index.ts";
import type { Plan, View } from "#/plan-act/index.ts";
import { UNDERLINE } from "#/take/index.ts";

import { isInFlow } from "./flow.ts";
import { lengthsText } from "./lengths.ts";
import { across, problem, rule } from "./lines.ts";
import type { Attempt, Draft, Line } from "./lines.ts";
import { changeProblems, foreignProblems, isEverywhere, lookShared, looksIn } from "./subject.ts";
import type { Subject } from "./subject.ts";

const lengthOf = (views: readonly View[], name: string): Option.Option<string> =>
  lengthsText(views, looksIn(views, name));

const allShow =
  (name: string, value: string) =>
  (views: readonly View[]): boolean =>
    pipe(
      views,
      Arr.every((view) => lookIn(view, name) === value),
    );

/** @hime5 plover.plover-act.decoration-lines.is-plain */
const isPlain = allShow(UNDERLINE.line, "none");

/** @hime5 plover.plover-act.decoration-lines.is-unstroked */
const isUnstroked = allShow("-webkit-text-stroke-width", "0px");

const underlined =
  ({ palette }: Plan) =>
  (views: readonly View[]): Option.Option<readonly Draft[]> => {
    if (isPlain(views)) {
      return Option.some([rule({ "text-decoration": "none" })]);
    }
    return Option.gen(function* underline() {
      const thickness = yield* lengthOf(views, UNDERLINE.thickness);
      const line = yield* lookShared(views, UNDERLINE.line);
      const style = yield* lookShared(views, UNDERLINE.style);
      const color = yield* lookShared(views, UNDERLINE.color);
      const paint = painted(palette)(color);
      return [rule({ "text-decoration": `${line} ${style} ${thickness} ${paint}` })];
    });
  };

const outlined =
  ({ palette }: Plan) =>
  (views: readonly View[]): Option.Option<readonly Draft[]> => {
    if (isUnstroked(views)) {
      return Option.some([rule({ "-webkit-text-stroke": "0" })]);
    }
    return Option.gen(function* outline() {
      const width = yield* lengthOf(views, "-webkit-text-stroke-width");
      const color = yield* lookShared(views, "-webkit-text-stroke-color");
      return [rule({ "-webkit-text-stroke": `${width} ${painted(palette)(color)}` })];
    });
  };

/** @hime5 plover.plover-act.decoration-lines.decoration */
interface Decoration {
  readonly drawnBy: string;
  readonly rest: string;
  readonly color: string;
  readonly others: readonly string[];
  readonly what: string;
  readonly make: (plan: Plan) => Attempt["make"];
}

/** @hime5 plover.plover-act.decoration-lines.underline */
const UNDERLINED: Decoration = {
  drawnBy: UNDERLINE.line,
  rest: "none",
  color: UNDERLINE.color,
  others: [UNDERLINE.style, UNDERLINE.thickness],
  what: "Its underline differs between screens",
  make: underlined,
};

/** @hime5 plover.plover-act.decoration-lines.stroke */
const STROKE: Decoration = {
  drawnBy: "-webkit-text-stroke-width",
  rest: "0px",
  color: "-webkit-text-stroke-color",
  others: [],
  what: "Its text stroke differs between screens",
  make: outlined,
};

const decorationOf =
  (subject: Subject) =>
  ({ drawnBy, rest, color, others, what, make }: Decoration): readonly Line[] => {
    if (isEverywhere(subject, drawnBy, rest)) {
      return changeProblems(subject, [drawnBy]);
    }
    return [
      ...changeProblems(subject, [drawnBy, color, ...others]),
      ...across(subject.plan, subject.part)({ what, make: make(subject.plan) }),
      ...foreignProblems(subject, color),
    ];
  };

const isUnderlinedAbove = (view: View): boolean =>
  lookIn(view, UNDERLINED_BY) === UNDERLINE_SOURCES.above ||
  (lookIn(view, UNDERLINED.drawnBy) === UNDERLINED.rest &&
    !(UNDERLINED.drawnBy in view.shot.changes));

const underlineLines = (subject: Subject): readonly Line[] => {
  const { plan, part } = subject;
  const views = viewsOf(plan, plan, part);
  if (!isInFlow(plan, part)) {
    return [
      ...decorationOf(subject)(UNDERLINED),
      ...pipe(
        views,
        Arr.filter((view) => lookIn(view, UNDERLINED_BY) === UNDERLINE_SOURCES.several),
        Arr.take(ONE),
        Arr.map(() =>
          problem(
            part,
            "Several elements around its words underline them, and an act draws one line",
          ),
        ),
      ),
    ];
  }
  if (pipe(views, Arr.every(isUnderlinedAbove))) {
    return [];
  }
  return decorationOf(subject)(UNDERLINED);
};

/** @internal */
export const decorationLines = (subject: Subject): readonly Line[] => [
  ...underlineLines(subject),
  ...decorationOf(subject)(STROKE),
];
