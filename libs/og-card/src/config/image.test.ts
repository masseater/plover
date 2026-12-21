import { expect, test } from "vite-plus/test";

import { ogImageFileIn } from "./image.ts";

test("画像は出力先の直下か、渡したディレクトリの下に置く", () => {
  expect(ogImageFileIn("")).toBe("og.png");
  expect(ogImageFileIn("site")).toBe("site/og.png");
});
