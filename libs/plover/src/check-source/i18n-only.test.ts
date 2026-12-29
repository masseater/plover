import { Array as Arr, Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { i18nGate } from "./i18n-only.ts";
import { findingsIn } from "./source-gate.ts";

/** @hime5 plover.i18n-only.test.raw-texts */
const RAW_TEXTS = 6;

const invariantsOf = (code: string): Promise<readonly string[]> =>
  findingsIn(i18nGate, "/app/src/page.ts", code).pipe(
    Effect.map(Arr.map(({ invariantId }) => invariantId)),
    Effect.runPromise,
  );

test("raw text in children, shorthand builders and labels fails the build", () =>
  expect(
    invariantsOf(`
      html.main.children(html.h1.children("Todos"), html.span("Count"), ok && "Shown");
      html.input.attr("placeholder", \`Name\`).attr("aria-label", "Search");
      html.p.children(String(count));
    `),
  ).resolves.toStrictEqual(Arr.replicate("plover/i18n-only/raw-text", RAW_TEXTS)));

test("catalog text, punctuation and attributes that are not shown pass", () =>
  expect(
    invariantsOf(`
      html.main.children(html.h1.children(messages.text("title")), " · ", html.p.children(formatNumber(1)));
      html.input.attr("type", "search").attr("aria-label", messages.text("search"));
      html.div.attr("aria-labelledby", html.id("tab", name)).children(html.el("my-widget"));
    `),
  ).resolves.toStrictEqual([]));

test("joining translated text and formatting outside Intl fail the build", () =>
  expect(
    invariantsOf(`
      const a = messages.text("hello") + name;
      const b = \`\${messages.text("hello")}!\`;
      const c = date.toLocaleDateString();
      const d = title.substring(0, 10);
    `),
  ).resolves.toStrictEqual([
    "plover/i18n-only/joined-text",
    "plover/i18n-only/joined-text",
    "plover/i18n-only/date-format",
    "plover/i18n-only/cut-text",
  ]));
