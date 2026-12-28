import { Array as Arr } from "effect";
import { expect, test } from "vite-plus/test";

import { stillPage } from "./snapshot.ts";

/** @hime5 plover.tune-theme.snapshot-test.served */
const SERVED = Arr.join(
  [
    "<!doctype html><html><head>",
    '<meta http-equiv="Content-Security-Policy" content="default-src none">',
    '<link rel="stylesheet" href="/todo/assets/index.css">',
    '<link rel="modulepreload" href="/todo/assets/start.js">',
    '<link rel="icon" href="/todo/icon.svg">',
    '<script type="module" src="/todo/assets/start.js"></script>',
    "</head><body>",
    '<img src="/todo/assets/photo.png" alt="">',
    '<a href="/todo/about">About</a>',
    '<img src="https://example.com/far.png" alt="">',
    "</body></html>",
  ],
  "",
);

test("a still page keeps no script, no stylesheet of its own and no content security policy", () => {
  const still = stillPage(SERVED, "/todo/");

  expect(still).not.toContain("<script");
  expect(still).not.toContain("modulepreload");
  expect(still).not.toContain("index.css");
  expect(still).not.toContain("Content-Security-Policy");
});

test("a still page loads the app's files from the copied folder and only the shared sheet", () => {
  const still = stillPage(SERVED, "/todo/");

  expect(still).toContain('href="app/icon.svg"');
  expect(still).toContain('src="app/assets/photo.png"');
  expect(still).toContain('<link rel="stylesheet" href="app/app.css">');
});

test("a still page leaves links between pages and files of other sites as they were", () => {
  const still = stillPage(SERVED, "/todo/");

  expect(still).toContain('href="/todo/about"');
  expect(still).toContain('src="https://example.com/far.png"');
});
