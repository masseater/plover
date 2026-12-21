import { Array as Arr } from "effect";
import { expect, test } from "vite-plus/test";

import { ogImageMeta, ogImageTags } from "./head.ts";

/** @hime5 og-card.head.test.image */
const IMAGE = { siteUrl: "https://example.test/site", alt: "Example" } as const;

test("サイトの URL の下にある画像の絶対 URL と寸法を og:image に載せる", () => {
  expect(ogImageMeta(IMAGE)).toContainEqual({
    property: "og:image",
    content: "https://example.test/site/og.png",
  });
  expect(ogImageMeta(IMAGE)).toContainEqual({
    property: "og:image:width",
    content: "1200",
  });
});

test("X のカードを大きい画像にする", () => {
  expect(ogImageMeta(IMAGE)).toContainEqual({
    name: "twitter:card",
    content: "summary_large_image",
  });
});

test("HTML へ差し込むタグはメタ情報と同じ属性を持つ", () => {
  expect(Arr.map(ogImageTags(IMAGE), ({ attrs }) => attrs)).toStrictEqual(ogImageMeta(IMAGE));
});
