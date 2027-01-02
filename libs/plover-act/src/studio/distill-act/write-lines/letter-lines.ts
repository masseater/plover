import { Array as Arr, Option, pipe } from "effect";

import { decorationLines } from "./decoration-lines.ts";
import { lengthsText } from "./lengths.ts";
import type { Line } from "./lines.ts";
import { across, rule } from "./lines.ts";
import { textPaintLines } from "./paint-lines.ts";
import { sizeLines } from "./sizes.ts";
import type { Subject } from "./subject.ts";
import { isEverywhere, looksIn } from "./subject.ts";

const runningLines = (subject: Subject): readonly Line[] =>
  pipe(
    [
      ["line-height", "normal"],
      ["white-space-collapse", "collapse"],
      ["text-wrap-mode", "wrap"],
    ] as const,
    Arr.filter(([name, rest]) => !isEverywhere(subject, name, rest)),
    Arr.flatMap(([name]) =>
      across(
        subject.plan,
        subject.part,
      )({
        what: `Its ${name} follows no rule of the screen size`,
        make: (views) =>
          pipe(
            lengthsText(views, looksIn(views, name)),
            Option.map((text) => [rule({ [name]: text })]),
          ),
      }),
    ),
  );

/** @internal */
export const letterLines = (subject: Subject): readonly Line[] => [
  ...sizeLines(subject.plan, subject.part),
  ...textPaintLines(subject),
  ...decorationLines(subject),
];

/** @internal */
export const typesetLines = (subject: Subject): readonly Line[] => {
  const { plan, part } = subject;
  if (plan.flows.has(part)) {
    return [...letterLines(subject), ...runningLines(subject)];
  }
  return sizeLines(plan, part);
};
