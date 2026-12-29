import { Array as Arr, Option, String as Str, pipe } from "effect";

import { NONE, ONE } from "./arithmetic.ts";
import { fit } from "./fit.ts";
import { lengthsText } from "./lengths.ts";
import { across, rule } from "./lines.ts";
import type { Attempt, Draft, Line } from "./lines.ts";
import { painted } from "./paints.ts";
import { BLOCK, INLINE, placing } from "./placing.ts";
import { column, lookIn, screenBases, sizeOfText, viewsOf } from "./plan.ts";
import type { View } from "./plan.ts";
import { foreignProblems, isEverywhere, looksIn } from "./subject.ts";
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

const writtenLine = (
  subject: Subject,
  what: string,
  make: (views: readonly View[], first: View) => Option.Option<readonly Draft[]>,
): readonly Line[] =>
  across(
    subject.plan,
    subject.part,
  )({
    what,
    make: (views) =>
      pipe(
        Arr.head(views),
        Option.flatMap((first) => make(views, first)),
      ),
  });

const lengthOf = (views: readonly View[], name: string): Option.Option<string> =>
  lengthsText(views, looksIn(views, name));

/** @internal */
export const decorationLines = (subject: Subject): readonly Line[] => {
  const { palette } = subject.plan;
  const decorated = writtenLine(subject, "Its underline differs between screens", (views, first) =>
    pipe(
      lengthOf(views, "text-decoration-thickness"),
      Option.map((thickness) => {
        const line = lookIn(first, "text-decoration-line");
        const style = lookIn(first, "text-decoration-style");
        const color = painted(palette)(lookIn(first, "text-decoration-color"));
        return [rule({ "text-decoration": `${line} ${style} ${thickness} ${color}` })];
      }),
    ),
  );
  const stroked = writtenLine(subject, "Its text stroke differs between screens", (views, first) =>
    pipe(
      lengthOf(views, "-webkit-text-stroke-width"),
      Option.map((width) => {
        const color = painted(palette)(lookIn(first, "-webkit-text-stroke-color"));
        return [rule({ "-webkit-text-stroke": `${width} ${color}` })];
      }),
    ),
  );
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

/** @internal */
export const isPlacedText = ({ plan, part }: Subject): boolean =>
  viewsOf(plan, plan, part).length > NONE;
