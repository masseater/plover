import { Array as Arr, Cause, Option, pipe } from "effect";
import { AsyncResult } from "effect/reactivity";
import { expect, expectTypeOf, test } from "vite-plus/test";

import { settled, settledList, together } from "./shown.ts";
import type { NotList } from "./shown.ts";

/** @hime5 plover.shown.test.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 plover.shown.test.failed-one */
const failedOne = Cause.fail("no");

/** @hime5 plover.shown.test.singles */
const singles = [
  AsyncResult.initial<number, string>(),
  AsyncResult.failure<number, string>(failedOne),
  AsyncResult.success<number, string>(SINGLE_UNIT),
];

/** @hime5 plover.shown.test.lists */
const lists = [
  AsyncResult.initial<readonly number[], string>(),
  AsyncResult.failure<readonly number[], string>(failedOne),
  AsyncResult.success<readonly number[], string>([SINGLE_UNIT]),
];

test("a list cannot go through shown, so empty is never left out", () => {
  expectTypeOf<NotList<readonly number[]>>().not.toEqualTypeOf<unknown>();
  expectTypeOf<NotList<number>>().toEqualTypeOf<unknown>();
});

test("settled has the value only once it is ready", () => {
  expect(
    pipe(
      singles,
      Arr.map((result) => settled(result)),
    ),
  ).toStrictEqual([Option.none(), Option.none(), Option.some(SINGLE_UNIT)]);
});

test("settledList has the items only once they are ready", () => {
  expect(
    pipe(
      lists,
      Arr.map((result) => settledList(result)),
    ),
  ).toStrictEqual([[], [], [SINGLE_UNIT]]);
});

test("together waits for every query", () => {
  const waiting = together({
    one: AsyncResult.success<number, string>(SINGLE_UNIT),
    two: AsyncResult.initial<number, string>(),
  });

  expect(settled(waiting)).toStrictEqual(Option.none());
});
