import { Array as Arr, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { physicalIn, reportsOf } from "./logical-css.ts";

test("physical directions are found with their logical replacement", () => {
  const found = physicalIn(
    "app.css",
    ".a{margin-left:1px;padding-right:2px;left:0;text-align:right;float:left;border-top-left-radius:1px}",
  );

  expect(
    pipe(
      found,
      Arr.map(({ instead }) => instead),
    ),
  ).toStrictEqual([
    "margin-inline-start",
    "padding-inline-end",
    "inset-inline-start",
    "text-align: end",
    "float: start",
    "border-start-start-radius",
  ]);
});

test("logical properties and centered text pass", () => {
  expect(
    physicalIn(
      "app.css",
      ".a{margin-inline-start:1px;inset-inline-end:0;text-align:center;margin:0 auto}",
    ),
  ).toStrictEqual([]);
});

test("a bundled stylesheet with a physical direction is reported by file", () => {
  expect(
    reportsOf({
      "app.css": { type: "asset", fileName: "app.css", source: ".a{margin-left:1px}" },
      "ok.css": { type: "asset", fileName: "ok.css", source: ".a{margin-inline-start:1px}" },
      "app.js": { type: "chunk", fileName: "app.js" },
    }),
  ).toStrictEqual([expect.stringContaining("margin-left (use margin-inline-start)")]);
});
