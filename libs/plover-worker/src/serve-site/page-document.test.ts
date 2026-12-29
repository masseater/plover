import { Option } from "effect";
import { expect, test } from "vite-plus/test";

import { withPageTags } from "./page-document.ts";

/** @hime5 plover.page-document.test.template */
const TEMPLATE = '<head><link rel="stylesheet" href="/index.css" /></head><body></body>';

test("a page's own files come after the files every page shares", () => {
  const tags = '<link rel="stylesheet" href="/StagePage.css" />';

  expect(withPageTags(TEMPLATE, Option.some(tags))).toBe(
    '<head><link rel="stylesheet" href="/index.css" /><link rel="stylesheet" href="/StagePage.css" /></head><body></body>',
  );
  expect(withPageTags(TEMPLATE, Option.none())).toBe(TEMPLATE);
});
