import { Hex } from "effect/encoding";
import { expect, test } from "vite-plus/test";

import { icoOf } from "./icons.ts";

/** @hime5 plover.icons.test.png */
const PNG = new TextEncoder().encode("png!");

/** @hime5 plover.icons.test.size */
const SIZE = 32;

/** @hime5 plover.icons.test.directory */
const DIRECTORY = "00000100010020200000010020000400000016000000";

test("the favicon is an ICO directory of one 32 pixel PNG, followed by the PNG", () => {
  expect(Hex.encode(icoOf(PNG, SIZE))).toBe(`${DIRECTORY}${Hex.encode(PNG)}`);
});
