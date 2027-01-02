import { Array as Arr, String as Str, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { MIB, limitProblems } from "./platform-limits.ts";

/** @hime5 plover.platform-limits.test.asset-files */
const ASSET_FILES = 100_000;

/** @hime5 plover.platform-limits.test.asset-mib */
const ASSET_MIB = 25;

/** @hime5 plover.platform-limits.test.worker-mib */
const WORKER_MIB = 64;

/** @hime5 plover.platform-limits.test.header-rules */
const HEADER_RULES = 100;

/** @hime5 plover.platform-limits.test.line-characters */
const LINE_CHARACTERS = 2000;

/** @hime5 plover.platform-limits.test.over */
const OVER = 1;

/** @hime5 plover.platform-limits.test.start-index */
const START_INDEX = 0;

/** @hime5 plover.platform-limits.test.after-head */
const AFTER_HEAD = 1;

/** @hime5 plover.platform-limits.test.no-amount */
const NO_AMOUNT = 0;

/** @hime5 plover.platform-limits.test.one-problem */
const ONE_PROBLEM = 1;

/** @hime5 plover.platform-limits.test.two-problems */
const TWO_PROBLEMS = 2;

/** @hime5 plover.platform-limits.test.fits */
const fits = {
  assets: [{ path: "assets/app.js", bytes: MIB }],
  headers: "/*\n  X-Content-Type-Options: nosniff\n",
  worker: [{ path: "index.js", bytes: MIB }],
};

const rules = (count: number): string =>
  pipe(
    Arr.makeBy(count, (index) => `/page-${index}\n  X-Robots-Tag: noindex`),
    Arr.join("\n"),
  );

test("a build within every Cloudflare limit has no problems", () => {
  expect(limitProblems(fits)).toStrictEqual([]);
});

test("an asset over 25 MiB and a Worker over 64 MiB are named with their size", () => {
  const problems = limitProblems({
    ...fits,
    assets: [{ path: "video/intro.mp4", bytes: ASSET_MIB * MIB + OVER }],
    worker: [{ path: "index.js", bytes: WORKER_MIB * MIB + OVER }],
  });

  expect(problems).toHaveLength(TWO_PROBLEMS);
  expect(problems[START_INDEX]).toContain("video/intro.mp4");
  expect(problems[AFTER_HEAD]).toContain("64 MiB");
});

test("more than 100,000 assets is a problem", () => {
  const assets = Arr.makeBy(ASSET_FILES + OVER, (index) => ({ path: `a/${index}`, bytes: OVER }));

  expect(limitProblems({ ...fits, assets })).toHaveLength(ONE_PROBLEM);
});

test("_headers over 100 rules or with a line over 2,000 characters is a problem, and comments do not count", () => {
  const many = limitProblems({ ...fits, headers: `# note\n${rules(HEADER_RULES + OVER)}` });
  const exact = limitProblems({ ...fits, headers: `# note\n${rules(HEADER_RULES)}` });
  const long = limitProblems({
    ...fits,
    headers: `/*\n  Content-Security-Policy: ${Str.repeat(LINE_CHARACTERS)("a")}\n`,
  });

  expect([many.length, exact.length, long.length]).toStrictEqual([
    ONE_PROBLEM,
    NO_AMOUNT,
    ONE_PROBLEM,
  ]);
  expect(long[START_INDEX]).toContain("line 2");
});

test("two rules that both set Cache-Control for the same pattern are a problem, because Cloudflare joins the values", () => {
  const joined = limitProblems({
    ...fits,
    headers:
      "/assets/*\n  Cache-Control: public, max-age=31536000\n/assets/*\n  Cache-Control: no-cache\n",
  });
  const detached = limitProblems({
    ...fits,
    headers:
      "/assets/*\n  Cache-Control: public, max-age=31536000\n/assets/*\n  ! Cache-Control\n  Cache-Control: no-cache\n",
  });

  expect([joined.length, detached.length]).toStrictEqual([ONE_PROBLEM, NO_AMOUNT]);
});

test("a placeholder rule overlaps a splat rule over the same paths, and rules under different paths do not", () => {
  const overlapping = limitProblems({
    ...fits,
    headers: "/items/*\n  Cache-Control: no-cache\n/items/:id\n  Cache-Control: no-store\n",
  });
  const apart = limitProblems({
    ...fits,
    headers: "/items/*\n  Cache-Control: no-cache\n/users/:id/*\n  Cache-Control: no-store\n",
  });

  expect([overlapping.length, apart.length]).toStrictEqual([ONE_PROBLEM, NO_AMOUNT]);
});

test("only the Worker's modules count toward its size, not source maps or the Vite manifest", () => {
  const half = (WORKER_MIB * MIB) / TWO_PROBLEMS;
  const problems = limitProblems({
    ...fits,
    worker: [
      { path: "index.js", bytes: half },
      { path: "index.js.map", bytes: half + OVER },
      { path: ".vite/manifest.json", bytes: half },
      { path: "chunk.mjs", bytes: OVER },
    ],
  });

  expect(problems).toStrictEqual([]);
});

test("modules in subdirectories and Wasm count toward the Worker size", () => {
  const half = (WORKER_MIB * MIB) / TWO_PROBLEMS;
  const problems = limitProblems({
    ...fits,
    worker: [
      { path: "index.js", bytes: half },
      { path: "wasm/engine.wasm", bytes: half + OVER },
    ],
  });

  expect(problems).toHaveLength(ONE_PROBLEM);
});
