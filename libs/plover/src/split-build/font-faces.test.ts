import { expect, test } from "vite-plus/test";

import { fontFaceProblems } from "./font-faces.ts";

test("a font face without metric overrides or a swapping display fails the build", () => {
  expect(
    fontFaceProblems(
      "app.css",
      '@font-face{font-family:"Brand";src:url(brand.woff2);font-display:block}',
    ),
  ).toStrictEqual([
    'app.css declares @font-face for "Brand" without size-adjust, so text shifts when the font arrives. Add size-adjust, ascent-override and descent-override that match the fallback font.',
    'app.css declares @font-face for "Brand" without font-display: swap or optional, so text stays hidden while the font loads.',
  ]);
});

test("a font face that matches its fallback and swaps in passes", () => {
  expect(
    fontFaceProblems(
      "app.css",
      '@font-face{font-family:"Brand";src:url(brand.woff2);font-display:swap;size-adjust:104%;ascent-override:90%}',
    ),
  ).toStrictEqual([]);
});
