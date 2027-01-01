import { Array as Arr, Schema, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { lineSchema, linesSchema } from "./bounded-text.ts";

/** @hime5 plover.bounded-text.test.max */
const MAX = 5;

const taken =
  (schema: typeof Schema.String) =>
  (texts: readonly string[]): readonly string[] =>
    pipe(texts, Arr.filter(Schema.is(schema)));

test("a line is one filled line up to its maximum length", () => {
  const texts = ["milk", " a b ", "12345", "", "   ", "123456", "a\nb", "a\n", "\na"];

  expect(taken(lineSchema({ max: MAX }))(texts)).toStrictEqual(["milk", " a b ", "12345"]);
});

test("lines are filled and may break, and either may be blank when it says so", () => {
  const texts = ["", "  ", "a", "a\nb", "\n \n", "123456"];

  expect(taken(linesSchema({ max: MAX }))(texts)).toStrictEqual(["a", "a\nb"]);
  expect(taken(lineSchema({ max: MAX, allowBlank: true }))(texts)).toStrictEqual(["", "  ", "a"]);
  expect(taken(linesSchema({ max: MAX, allowBlank: true }))(texts)).toStrictEqual([
    "",
    "  ",
    "a",
    "a\nb",
    "\n \n",
  ]);
});
