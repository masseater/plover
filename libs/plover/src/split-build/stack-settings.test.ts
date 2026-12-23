import { expect, test } from "vite-plus/test";

import { stackProblems } from "./stack-settings.ts";

test("a stack that deploys the app through plover's website passes", () => {
  expect(stackProblems('yield* website("Web", { domain: "example.com" });')).toStrictEqual([]);
});

test("a stack that calls Website.Vite itself fails, because it can keep addresses from the Worker and drop traces", () => {
  expect(stackProblems('yield* Website.Vite("Web", { domain: "example.com" });')).toStrictEqual([
    expect.stringContaining('notFoundHandling: "none"'),
  ]);
});
