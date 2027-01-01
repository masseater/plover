import { Array as Arr, Effect, Schema, String as Str, pipe } from "effect";
import { HtmlServer } from "effect/ui/html";
import { expect, test } from "vite-plus/test";

import { plain } from "#/plain/index.ts";

import { Markdown } from "./markdown.ts";

/** @hime5 plover.markdown.test.page */
const Page = plain("Page", Schema.Struct({ source: Schema.String }), (html, { source }) =>
  html.div.children(Markdown(html, { source, level: 3 })),
);

const drawn = (...lines: readonly string[]): Effect.Effect<string> =>
  HtmlServer.renderToHtml(Page, { source: Arr.join(lines, "\n") }).pipe(
    Effect.map(({ html }) => html),
  );

const partsIn = (html: string, parts: readonly string[]): readonly string[] =>
  pipe(
    parts,
    Arr.filter((part) => Str.includes(part)(html)),
  );

/** @hime5 plover.markdown.test.unsafe-parts */
const UNSAFE_PARTS = ["<script", "<img", "alert(2)", "text/html", "<a "];

test("HTML that a user writes is shown as text, and an address that runs code is dropped", () =>
  Effect.gen(function* shown() {
    const html = yield* drawn(
      "<script>alert(1)</script>",
      "",
      "<img src=x onerror=alert(1)>",
      "",
      "[run](javascript:alert(2)) [tab](java\tscript:alert(3)) [data](data:text/html,x)",
    );

    expect(partsIn(html, UNSAFE_PARTS)).toStrictEqual([]);
    expect(partsIn(html, ["&lt;script", "run"])).toStrictEqual(["&lt;script", "run"]);
  }).pipe(Effect.runPromise));

/** @hime5 plover.markdown.test.before-links */
const BEFORE_LINKS = 1;

/** @hime5 plover.markdown.test.marks */
const MARKS = ['rel="ugc nofollow noreferrer"', 'target="_blank"'] as const;

test("a link to another site opens a new tab and passes no credit to it, and a link of the site stays plain", () =>
  Effect.gen(function* marked() {
    const html = yield* drawn(
      String.raw`[away](https://example.com) [hidden](//example.com) [back](/\example.com)`,
      "",
      "[mail](mailto:someone@example.invalid) [home](/about)",
    );
    const [rel, target] = MARKS;
    const links = pipe(
      Str.split(html, "<a "),
      Arr.drop(BEFORE_LINKS),
      Arr.map((link) => partsIn(link, MARKS)),
    );

    expect(links).toStrictEqual([[rel, target], [rel, target], [rel, target], [rel], []]);
  }).pipe(Effect.runPromise));

test("headings start under the heading of the page, and a picture of another site shows its words", () =>
  Effect.gen(function* placed() {
    const wanted = ["<h3>Plan", "<h6>Detail", "cat"];
    const html = yield* drawn(
      "# Plan",
      "",
      "###### Detail",
      "",
      "![cat](https://example.com/a.png)",
    );

    expect(partsIn(html, [...wanted, "example.com"])).toStrictEqual(wanted);
  }).pipe(Effect.runPromise));
