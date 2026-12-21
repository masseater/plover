// @vitest-environment happy-dom
import { expect, test } from "vite-plus/test";

import { ensureShaderStyle } from "./stage.ts";

/** @hime5 plover.design-system.stage.test.sheet-count */
const SHEET_COUNT = 1;

test("the shader stylesheet is written as text once, before the library would write it as HTML", () => {
  ensureShaderStyle(document);
  ensureShaderStyle(document);

  const sheets = document.querySelectorAll("style[data-paper-shader]");

  expect(sheets).toHaveLength(SHEET_COUNT);
  expect(Array.from(sheets, (sheet) => sheet.textContent)).toStrictEqual([
    expect.stringContaining("@layer paper-shaders"),
  ]);
});
