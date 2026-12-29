import { encodedPath } from "@r_masseater/plover-model/app-definition";
import { Array as Arr, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { fileOf, linksOf } from "./prerender-paths.ts";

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

test("a page becomes the file that Cloudflare serves for its path", () => {
  expect([
    fileOf("/docs/", "/docs/"),
    fileOf("/docs/", "/docs/a/b"),
    fileOf("/", "/a/"),
  ]).toStrictEqual(["index.html", "a/b.html", "a/index.html"]);
});

test("a page whose path is not ASCII is one file under the name Cloudflare looks up, however it was reached", () => {
  const listed = [encodedPath("/docs/shelf/買 う"), encodedPath("/docs/tags/c++")];
  const linked = linksOf("/docs/")(
    '<a href="/docs/shelf/買 う">buy</a><a href="/docs/tags/c%2B%2B">C++</a>',
  );

  expect(listed).toStrictEqual(linked);
  expect(
    pipe(
      listed,
      Arr.map((page) => fileOf("/docs/", page)),
    ),
  ).toStrictEqual(["shelf/買 う.html", "tags/c++.html"]);
});

test("an encoded slash or a broken escape stays as it is, so no page is written outside its folder", () => {
  expect([fileOf("/", "/..%2F..%2Fa/b"), fileOf("/", "/100%/%E8")]).toStrictEqual([
    "..%2F..%2Fa/b.html",
    "100%/%E8.html",
  ]);
});
