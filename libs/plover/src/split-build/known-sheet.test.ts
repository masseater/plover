import { expect, test } from "vite-plus/test";

import { sheetOf, unicodeRange } from "./known-sheet.ts";
import { charactersOf } from "./known-text.ts";

test("characters next to each other are written as one range, in order", () => {
  expect(unicodeRange(charactersOf(["日CBAc"]))).toBe("U+41-43,U+63,U+65e5");
});

test("a face swaps in and covers only the characters that its file holds", () => {
  expect(
    sheetOf([
      {
        face: { name: "noto-sans-jp", family: "Brand Known", weight: "700", files: [] },
        file: "brand.woff2",
        font: Uint8Array.of(),
        stretch: "normal",
        characters: charactersOf(["A"]),
      },
    ]),
  ).toBe(
    '@font-face{font-family:"Brand Known";font-style:normal;font-display:swap;font-stretch:normal;font-weight:700;src:url("./brand.woff2") format("woff2");unicode-range:U+41}',
  );
});
