import { Array as Arr, Cause, Option, pipe } from "effect";
import { AsyncResult } from "effect/reactivity";
import { expect, expectTypeOf, test } from "vite-plus/test";

import { settled, shown, shownList, together } from "./shown.ts";
import type { NotList } from "./shown.ts";

/** @hime5 plover.shown.test.one */
const ONE = 1;

const LOADING = (): string => "loading";

const FAILED = (): string => "failed";

/** @hime5 plover.shown.test.single */
const single = {
  loading: LOADING,
  failed: FAILED,
  ready: (found: number): string => `ready ${found.toString()}`,
};

/** @hime5 plover.shown.test.list */
const list = {
  loading: LOADING,
  failed: FAILED,
  empty: (): string => "empty",
  ready: (items: readonly [number, ...number[]]): string => `ready ${items.length.toString()}`,
};

/** @hime5 plover.shown.test.failed-one */
const failedOne = Cause.fail("no");

/** @hime5 plover.shown.test.singles */
const singles = [
  AsyncResult.initial<number, string>(),
  AsyncResult.failure<number, string>(failedOne),
  AsyncResult.success<number, string>(ONE),
];

/** @hime5 plover.shown.test.lists */
const lists = [
  AsyncResult.initial<readonly number[], string>(),
  AsyncResult.failure<readonly number[], string>(failedOne),
  AsyncResult.success<readonly number[], string>([]),
  AsyncResult.success<readonly number[], string>([ONE]),
];

test("a single value shows loading, failed or ready", () => {
  expect(
    pipe(
      singles,
      Arr.map((result) => shown(result, single)),
    ),
  ).toStrictEqual(["loading", "failed", "ready 1"]);
});

test("a list also shows empty when it has no item", () => {
  expect(
    pipe(
      lists,
      Arr.map((result) => shownList(result, list)),
    ),
  ).toStrictEqual(["loading", "failed", "empty", "ready 1"]);
});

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
  ).toStrictEqual([Option.none(), Option.none(), Option.some(ONE)]);
});

/** @hime5 plover.shown.test.waiting */
const waiting = together({
  one: AsyncResult.success<number, string>(ONE),
  two: AsyncResult.initial<number, string>(),
});

test("together waits for every query", () => {
  expect(
    shown(waiting, {
      loading: LOADING,
      failed: FAILED,
      ready: ({ one }): string => `ready ${one.toString()}`,
    }),
  ).toBe("loading");
});
