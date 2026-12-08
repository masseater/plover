import { Array as Arr } from "effect";
import { expect, test } from "vite-plus/test";

import { fileOf, linksOf, pagePath } from "./prerender-paths.ts";

/** @hime5 plover.prerender-paths.test.page */
const PAGE = Arr.join(
  [
    '<a href="/docs/guide">guide</a>',
    '<a href="/docs/guide#top">again</a>',
    '<a href="/docs/assets/app.js">script</a>',
    '<a href="/docs/_rpc">rpc</a>',
    '<a href="/other">elsewhere</a>',
    '<a href="https://example.com/docs/x">outside</a>',
    '<a href="/docs/search?q=1">search</a>',
  ],
  "",
);

test("the crawl follows only page links inside the base, once each, without query or hash", () => {
  expect(linksOf("/docs/")(PAGE)).toStrictEqual(["/docs/guide", "/docs/search"]);
});

test("a prerender path is relative to the base, and / is the base itself", () => {
  expect([
    pagePath("/docs/")("/"),
    pagePath("/docs/")("/guide"),
    pagePath("/")("/guide"),
  ]).toStrictEqual(["/docs/", "/docs/guide", "/guide"]);
});

test("a page becomes the file that Cloudflare serves for its path", () => {
  expect([
    fileOf("/docs/", "/docs/"),
    fileOf("/docs/", "/docs/a/b"),
    fileOf("/", "/a/"),
  ]).toStrictEqual(["index.html", "a/b.html", "a/index.html"]);
});
