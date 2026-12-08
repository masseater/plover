import { Hex } from "effect/encoding";
import { expect, test } from "vite-plus/test";

import { icoOf } from "./icons.ts";

const PNG = new TextEncoder().encode("png!");

const SIZE = 32;

const DIRECTORY = "00000100010020200000010020000400000016000000";

test("the favicon is an ICO directory of one 32 pixel PNG, followed by the PNG", () => {
  expect(Hex.encode(icoOf(PNG, SIZE))).toBe(`${DIRECTORY}${Hex.encode(PNG)}`);
});
