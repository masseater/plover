import { Array as Arr, Option, String as Str, pipe } from "effect";

import { ONLY_ENTRY, START_INDEX } from "#/arithmetic/index.ts";
import { fit } from "#/studio/distill-act/fit-terms/index.ts";
import { column, lookIn, screenBases, sizeOfText } from "#/studio/distill-act/plan-act/index.ts";
import type { View } from "#/studio/distill-act/plan-act/index.ts";

import { across, rule } from "./lines.ts";
import type { Attempt, Line } from "./lines.ts";
import { BLOCK, INLINE, placing } from "./placing.ts";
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

/** @internal */
export const isBlankText = ({ plan, part }: Subject): boolean =>
  pipe(
    Arr.get(plan.parts, part),
    Option.exists(({ texts }) => Str.trim(texts[START_INDEX] ?? "").length < ONLY_ENTRY),
  );
