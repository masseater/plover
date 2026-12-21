import { Record as Rec, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { indentOf, pulseStepOf } from "./marks.ts";

/** @hime5 plover.marks.test.indent-cases */
const INDENT_CASES = { "-1": 0, "0": 0, "2.6": 2, "7": 7, "12": 7 } as const;

/** @hime5 plover.marks.test.pulse-cases */
const PULSE_CASES = { "-3": 0, "1": 1, "4": 4, "9": 4 } as const;

test("a depth outside the indent scale lands on its nearest level", () => {
  const levels = pipe(
    INDENT_CASES,
    Rec.map((_level, depth) => indentOf(Number(depth))),
  );

  expect(levels).toStrictEqual(INDENT_CASES);
});

test("a step outside the pulse scale lands on its nearest step", () => {
  const steps = pipe(
    PULSE_CASES,
    Rec.map((_step, step) => pulseStepOf(Number(step))),
  );

  expect(steps).toStrictEqual(PULSE_CASES);
});
