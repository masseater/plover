import { expect, test } from "vite-plus/test";

import { decodedPath, encodedPath, pagePath } from "./page-path.ts";

test("a page path is relative to the base, and / is the base itself", () => {
  expect([
    pagePath("/docs/")("/"),
    pagePath("/docs/")("/guide"),
    pagePath("/")("/guide"),
  ]).toStrictEqual(["/docs/", "/docs/guide", "/guide"]);
});

test("a path is encoded the way the router prints it, whether it was encoded or not", () => {
  expect([
    encodedPath("/tags/c++"),
    encodedPath("/tags/c%2B%2B"),
    encodedPath("/shelf/買 う"),
    encodedPath("/shelf/%E8%B2%B7%20%E3%81%86"),
  ]).toStrictEqual([
    "/tags/c%2B%2B",
    "/tags/c%2B%2B",
    "/shelf/%E8%B2%B7%20%E3%81%86",
    "/shelf/%E8%B2%B7%20%E3%81%86",
  ]);
});

test("an encoded slash or a broken escape stays as it is", () => {
  expect([encodedPath("/a%2Fb/100%"), decodedPath("/a%2Fb/100%/%2B")]).toStrictEqual([
    "/a%2Fb/100%",
    "/a%2Fb/100%/+",
  ]);
});
