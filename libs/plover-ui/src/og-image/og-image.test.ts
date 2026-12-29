import { expect, test } from "vite-plus/test";

import { ogImageOf } from "./og-image.ts";

test.each([
  ["", "/", "/_og/index.png"],
  ["", "/songs", "/_og/songs.png"],
  ["", "/songs/250", "/_og/songs/250.png"],
  ["/", "/", "/_og/index.png"],
  ["/", "/songs", "/_og/songs.png"],
  ["/docs/", "/docs/", "/docs/_og/index.png"],
  ["/docs/", "/docs/guide", "/docs/_og/guide.png"],
  ["/en", "/en", "/en/_og/index.png"],
  ["/en", "/en/guide", "/en/_og/guide.png"],
])('under the base "%s", the page %s has its image at %s', (base, page, image) => {
  expect(ogImageOf(base, page)).toBe(image);
});
