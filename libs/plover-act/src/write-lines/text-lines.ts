import { Array as Arr, Option, String as Str, pipe } from "effect";

import { NONE, ONE } from "#/arithmetic/index.ts";
import { fit } from "#/fit-terms/index.ts";
import { painted } from "#/paints/index.ts";
import { column, lookIn, screenBases, sizeOfText } from "#/plan-act/index.ts";
import type { Plan, View } from "#/plan-act/index.ts";

import { lengthsText } from "./lengths.ts";
import { across, rule } from "./lines.ts";
import type { Attempt, Draft, Line } from "./lines.ts";
import { BLOCK, INLINE, placing } from "./placing.ts";
import { foreignProblems, isEverywhere, lookShared, looksIn } from "./subject.ts";
import type { Subject } from "./subject.ts";

/** @hime5 plover.plover-act.text-lines.worded */
const WORDED = { words: true };

/** @hime5 plover.plover-act.text-lines.line-tolerance */
const LINE_TOLERANCE = 1.1;

const thicknessOf = (view: View): number => {
  if (Str.startsWith("vertical")(lookIn(view, "writing-mode"))) {
    return view.box.width;
  }
  return view.box.height;
};

/** @hime5 plover.plover-act.text-lines.lead */
const LEAD: Attempt = {
  what: "The height of its line follows no rule of the screen size",
  read: thicknessOf,
  make: (views) =>
    pipe(
      fit({
        values: column(views, thicknessOf),
        bases: { ...screenBases(views), em: column(views, sizeOfText) },
        tolerance: LINE_TOLERANCE,
        limits: false,
      }),
      Option.map((text) => [rule({ "line-height": text, "white-space": "nowrap" })]),
    ),
};

/** @internal */
export const wordPlaceLines = ({ plan, part }: Subject): readonly Line[] => {
  const put = across(plan, part);
  return [
    ...put(LEAD),
    ...put(placing(plan, INLINE, WORDED)),
    ...put(placing(plan, BLOCK, WORDED)),
  ];
};

const writtenLine = (subject: Subject, what: string, make: Attempt["make"]): readonly Line[] =>
  across(subject.plan, subject.part)({ what, make });

const lengthOf = (views: readonly View[], name: string): Option.Option<string> =>
  lengthsText(views, looksIn(views, name));

const allShow =
  (name: string, value: string) =>
  (views: readonly View[]): boolean =>
    pipe(
      views,
      Arr.every((view) => lookIn(view, name) === value),
    );

/** @hime5 plover.plover-act.text-lines.is-plain */
const isPlain = allShow("text-decoration-line", "none");

/** @hime5 plover.plover-act.text-lines.is-unstroked */
const isUnstroked = allShow("-webkit-text-stroke-width", "0px");

const underlined =
  ({ palette }: Plan) =>
  (views: readonly View[]): Option.Option<readonly Draft[]> => {
    if (isPlain(views)) {
      return Option.some([rule({ "text-decoration": "none" })]);
    }
    return Option.gen(function* underline() {
      const thickness = yield* lengthOf(views, "text-decoration-thickness");
      const line = yield* lookShared(views, "text-decoration-line");
      const style = yield* lookShared(views, "text-decoration-style");
      const color = yield* lookShared(views, "text-decoration-color");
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

/** @internal */
export const decorationLines = (subject: Subject): readonly Line[] => {
  const { plan } = subject;
  const decorated = writtenLine(subject, "Its underline differs between screens", underlined(plan));
  const stroked = writtenLine(subject, "Its text stroke differs between screens", outlined(plan));
  return [
    ...pipe(
      [...decorated, ...foreignProblems(subject, "text-decoration-color")],
      Arr.filter(() => !isEverywhere(subject, "text-decoration-line", "none")),
    ),
    ...pipe(
      [...stroked, ...foreignProblems(subject, "-webkit-text-stroke-color")],
      Arr.filter(() => !isEverywhere(subject, "-webkit-text-stroke-width", "0px")),
    ),
  ];
};

/** @internal */
export const runningLines = (subject: Subject): readonly Line[] =>
  pipe(
    [
      ["line-height", "normal"],
      ["white-space-collapse", "collapse"],
      ["text-wrap-mode", "wrap"],
    ] as const,
    Arr.filter(([name, rest]) => !isEverywhere(subject, name, rest)),
    Arr.flatMap(([name]) =>
      writtenLine(subject, `Its ${name} follows no rule of the screen size`, (views) =>
        pipe(
          lengthOf(views, name),
          Option.map((text) => [rule({ [name]: text })]),
        ),
      ),
    ),
  );

/** @internal */
export const isBlankText = ({ plan, part }: Subject): boolean =>
  pipe(
    Arr.get(plan.parts, part),
    Option.exists(({ texts }) => Str.trim(texts[NONE] ?? "").length < ONE),
  );
