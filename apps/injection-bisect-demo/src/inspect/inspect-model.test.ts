import { Option } from "effect";
import { expect, test } from "vite-plus/test";

import { INITIAL, isReady } from "./inspect-model.ts";

test("a run needs text and a model, and no run in progress", () => {
  expect(isReady(INITIAL)).toBe(true);
  expect(isReady({ ...INITIAL, text: " \n" })).toBe(false);
  expect(
    isReady({
      ...INITIAL,
      run: Option.some({ text: "", model: "", format: "", events: [] }),
    }),
  ).toBe(false);
});
