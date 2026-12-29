import { Array as Arr, Option, pipe } from "effect";

import { borderLines } from "./border-lines.ts";
import { flowLines, stillnessProblems } from "./box-lines.ts";
import { isInFlow } from "./flow.ts";
import { letterLines, typesetLines } from "./letter-lines.ts";
import type { Line } from "./lines.ts";
import { motionLines } from "./motion-lines.ts";
import { boxPaintLines } from "./paint-lines.ts";
import { layerLines, visibilityLines } from "./steps.ts";
import type { Subject } from "./subject.ts";

const wordLines = (subject: Subject): readonly Line[] => {
  if (isInFlow(subject.plan, subject.part)) {
    return [];
  }
  return [...letterLines(subject), ...visibilityLines(subject)];
};

const boxLines = (subject: Subject): readonly Line[] => [
  ...stillnessProblems(subject),
  ...typesetLines(subject),
  ...flowLines(subject),
  ...boxPaintLines(subject),
  ...borderLines(subject),
  ...motionLines(subject),
  ...layerLines(subject),
  ...visibilityLines(subject),
];

/** @internal */
export const partLines = (subject: Subject): readonly Line[] =>
  Option.match(
    pipe(
      Arr.get(subject.plan.parts, subject.part),
      Option.filter(({ kind }) => kind === "text"),
    ),
    { onNone: () => boxLines(subject), onSome: () => wordLines(subject) },
  );
