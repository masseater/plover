import { Array as Arr, Cause, Option, pipe } from "effect";
import { AsyncResult } from "effect/reactivity";
import { expect, expectTypeOf, test } from "vite-plus/test";

import { settled, shown, shownList, together } from "./shown.ts";
import type { NotList } from "./shown.ts";

const ONE = 1;

const LOADING = (): string => "loading";

const FAILED = (): string => "failed";

const single = {
  loading: LOADING,
  failed: FAILED,
  ready: (found: number): string => `ready ${found.toString()}`,
};

const list = {
  loading: LOADING,
  failed: FAILED,
  empty: (): string => "empty",
  ready: (items: readonly [number, ...number[]]): string => `ready ${items.length.toString()}`,
};

const failedOne = Cause.fail("no");

const singles = [
  AsyncResult.initial<number, string>(),
  AsyncResult.failure<number, string>(failedOne),
  AsyncResult.success<number, string>(ONE),
];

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
