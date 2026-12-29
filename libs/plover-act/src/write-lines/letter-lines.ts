import { decorationLines } from "./decoration-lines.ts";
import type { Line } from "./lines.ts";
import { textPaintLines } from "./paint-lines.ts";
import { sizeLines } from "./sizes.ts";
import type { Subject } from "./subject.ts";
import { runningLines } from "./text-lines.ts";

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
