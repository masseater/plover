import { expect, test } from "vite-plus/test";

import { facesIn, fontFaceProblems } from "./font-faces.ts";

test("a web font without a size-adjusted local fallback or a swapping display fails the build", () => {
  expect(
    fontFaceProblems(
      facesIn("app.css", '@font-face{font-family:"Brand";src:url(brand.woff2);font-display:block}'),
    ),
  ).toStrictEqual([
    'app.css declares @font-face for "Brand" without an @font-face "Brand Fallback" that takes a local font and sets size-adjust, ascent-override and descent-override, so text shifts when the font arrives.',
    'app.css declares @font-face for "Brand" without font-display: swap or optional, so text stays hidden while the font loads.',
  ]);
});

test("a web font that swaps in over a size-adjusted local fallback, even from another file, passes", () => {
  expect(
    fontFaceProblems([
      ...facesIn(
        "font.css",
        '@font-face{font-family:"Brand";src:url(brand.woff2);font-display:swap}',
      ),
      ...facesIn(
        "theme.css",
        '@font-face{font-family:"Brand Fallback";src:local("Arial");size-adjust:104%;ascent-override:90%;descent-override:22%}',
      ),
    ]),
  ).toStrictEqual([]);
});
