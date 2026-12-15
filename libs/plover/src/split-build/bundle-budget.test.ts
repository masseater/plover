import { Array as Arr, Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { budgetProblems } from "./bundle-budget.ts";

/** @hime5 plover.bundle-budget.test.scramble */
const SCRAMBLE = { factor: 2_654_435_761, modulus: 4_294_967_296, radix: 36, count: 200_000 };

/** @hime5 plover.bundle-budget.test.random-code */
const RANDOM_CODE = Arr.join(
  Arr.makeBy(SCRAMBLE.count, (index) =>
    ((index * SCRAMBLE.factor) % SCRAMBLE.modulus).toString(SCRAMBLE.radix),
  ),
  ";",
);

test("a first script over its gzipped budget names its largest modules, and a small one passes", () =>
  expect(
    budgetProblems({
      "big.js": {
        type: "chunk",
        fileName: "big.js",
        isEntry: true,
        code: RANDOM_CODE,
        modules: { "/a.ts": { renderedLength: 2048 }, "/b.ts": { renderedLength: 4096 } },
      },
      "small.js": { type: "chunk", fileName: "small.js", code: "export {}", modules: {} },
      "app.css": { type: "asset", fileName: "app.css" },
    }).pipe(Effect.runPromise),
  ).resolves.toStrictEqual([
    expect.stringMatching(
      /^big\.js is \d+ KiB gzipped, over the 450 KiB budget of the first script of a page\. .* Its largest modules: \/b\.ts \(4 KiB\), \/a\.ts \(2 KiB\)\.$/u,
    ),
  ]));
