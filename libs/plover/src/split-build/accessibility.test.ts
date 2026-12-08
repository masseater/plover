import { groupOf } from "@r_masseater/node-repo/text";
import { Array as Arr, Effect, Option, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { accessibilityProblems } from "./accessibility.ts";

/** @hime5 plover.accessibility.test.rule */
const RULE = /rule (?<id>[a-z-]+):/u;

const document = (body: string): string =>
  `<!doctype html><html lang="en"><head><title>Page</title></head><body><main><h1>Page</h1>${body}</main></body></html>`;

/** @hime5 plover.accessibility.test.described */
const DESCRIBED = '<img src="a.png" alt="A"><label>Name <input></label><a href="/b">Next</a>';

/** @hime5 plover.accessibility.test.bare */
const BARE = '<img src="a.png"><input id="q"><a href="/b"></a>';

const ruleOf = (problem: string): string =>
  pipe(
    groupOf("id")(RULE.exec(problem)),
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
