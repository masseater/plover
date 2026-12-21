import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import { expect, test, vi } from "vite-plus/test";

import { accessibilityProblems } from "./accessibility.ts";

/** @hime5 plover.accessibility.test.rule-prefix */
const RULE_PREFIX = "rule ";

/** @hime5 plover.accessibility.test.rule-suffix */
const RULE_SUFFIX = ":";

const document = (body: string): string =>
  `<!doctype html><html lang="en"><head><title>Page</title></head><body><main><h1>Page</h1>${body}</main></body></html>`;

/** @hime5 plover.accessibility.test.described */
const DESCRIBED = '<img src="a.png" alt="A"><label>Name <input></label><a href="/b">Next</a>';

/** @hime5 plover.accessibility.test.bare */
const BARE = '<img src="a.png"><input id="q"><a href="/b"></a>';

const ruleOf = (problem: string): string =>
  pipe(
    Str.indexOf(RULE_PREFIX)(problem),
    Option.map((start) => Str.slice(start + RULE_PREFIX.length)(problem)),
    Option.flatMap((rest) =>
      pipe(
        Str.indexOf(RULE_SUFFIX)(rest),
        Option.map((end) => Str.takeLeft(end)(rest)),
      ),
    ),
    Option.getOrElse(() => problem),
  );

test("a page whose image, input and link describe themselves has no problem", () =>
  Effect.gen(function* described() {
    const problems = yield* accessibilityProblems("/", document(DESCRIBED));

    expect(problems).toStrictEqual([]);
  }).pipe(Effect.runPromise));

test("the build names each accessibility rule that a page breaks", () =>
  Effect.gen(function* bare() {
    const problems = yield* accessibilityProblems("/form", document(BARE));

    expect(pipe(problems, Arr.map(ruleOf))).toStrictEqual(["image-alt", "label", "link-name"]);
  }).pipe(Effect.runPromise));

test("best practices beyond WCAG, such as one main landmark, fail the build too", () =>
  Effect.gen(function* landmarks() {
    const problems = yield* accessibilityProblems("/twice", document("<main>Second</main>"));

    expect(pipe(problems, Arr.map(ruleOf))).toContain("landmark-no-duplicate-main");
  }).pipe(Effect.runPromise));

test("a second copy of the auditor in the same process audits its own page", () =>
  Effect.gen(function* copies() {
    yield* accessibilityProblems("/first", document(DESCRIBED));
    vi.resetModules();
    const second = yield* Effect.promise(() => import("./accessibility.ts"));
    const problems = yield* second.accessibilityProblems("/form", document(BARE));

    expect(pipe(problems, Arr.map(ruleOf))).toStrictEqual(["image-alt", "label", "link-name"]);
  }).pipe(Effect.runPromise));
