import { expect, test } from "vite-plus/test";

import { pagePath } from "./page-path.ts";

test("a page path is relative to the base, and / is the base itself", () => {
  expect([
    pagePath("/docs/")("/"),
    pagePath("/docs/")("/guide"),
    pagePath("/")("/guide"),
  ]).toStrictEqual(["/docs/", "/docs/guide", "/guide"]);
});
