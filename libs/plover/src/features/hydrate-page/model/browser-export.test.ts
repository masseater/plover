import { Array as Arr, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { chunksOf } from "./browser-export.ts";

const ITEM_BYTES = 1000;

const PER_REQUEST = 61;

const MANY = 300;

const FIRST = 1;

const ONE = [FIRST];

const bytes = (items: readonly number[]): number => items.length * ITEM_BYTES;

test("1 回の送信が keepalive の 60 KiB と受け口の 256 件に収まるように分ける", () => {
  const chunks = chunksOf(Arr.range(FIRST, MANY), bytes);

  expect(Arr.flatten(chunks)).toStrictEqual(Arr.range(FIRST, MANY));
  expect(
    pipe(
      chunks,
      Arr.every((chunk) => chunk.length <= PER_REQUEST),
    ),
  ).toBe(true);
});

test("1 件だけで大きすぎるものは分けずにそのまま送る", () => {
  expect(chunksOf(ONE, () => Number.MAX_SAFE_INTEGER)).toStrictEqual([ONE]);
});
