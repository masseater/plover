import { Array as Arr, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { chunksOf } from "./browser-export.ts";

/** @hime5 plover.browser-export.test.item-bytes */
const ITEM_BYTES = 1000;

/** @hime5 plover.browser-export.test.per-request */
const PER_REQUEST = 30;

/** @hime5 plover.browser-export.test.many */
const MANY = 300;

/** @hime5 plover.browser-export.test.first */
const FIRST = 1;

/** @hime5 plover.browser-export.test.one */
const ONE = [FIRST];

const bytes = (items: readonly number[]): number => items.length * ITEM_BYTES;

test("続けて送る 2 回が keepalive の 60 KiB に一緒に収まるよう、1 回を 30 KiB と受け口の 256 件に分ける", () => {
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
