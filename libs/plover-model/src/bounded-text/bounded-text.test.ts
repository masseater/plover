import { Schema } from "effect";
import { expect, test } from "vite-plus/test";

import { lineSchema, linesSchema } from "./bounded-text.ts";

/** @hime5 plover.bounded-text.test.max */
const MAX = 5;

const takes = (schema: typeof Schema.String): ((text: string) => boolean) => Schema.is(schema);

test("a line is one filled line up to its maximum length", () => {
  const line = takes(lineSchema({ max: MAX }));

  expect(["milk", " a b ", "12345"].map(line)).toEqual([true, true, true]);
  expect(["", "   ", "123456", "a\nb", "a\n", "\na"].map(line)).toEqual(
    Array.from({ length: 6 }, () => false),
  );
});

test("lines are filled and may break, and either may be blank when it says so", () => {
  const lines = takes(linesSchema({ max: MAX }));
  const maybeLine = takes(lineSchema({ max: MAX, allowBlank: true }));
  const maybeLines = takes(linesSchema({ max: MAX, allowBlank: true }));

  expect(["a\nb", "\n a"].map(lines)).toEqual([true, true]);
  expect(["", "\n \n", "123456"].map(lines)).toEqual([false, false, false]);
  expect(["", "  ", "a", "a\nb"].map(maybeLine)).toEqual([true, true, true, false]);
  expect(["", "\n", "123456"].map(maybeLines)).toEqual([true, true, false]);
});
