import { Array as Arr, Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { domSinkGate } from "./dom-sinks.ts";
import { findingsIn } from "./source-gate.ts";

/** @hime5 plover.dom-sinks.test.html-sinks */
const HTML_SINKS = 7;

/** @hime5 plover.dom-sinks.test.script-urls */
const SCRIPT_URLS = 2;

const invariantsOf = (code: string): Promise<readonly string[]> =>
  findingsIn(domSinkGate, "/app/src/page.ts", code).pipe(
    Effect.map(Arr.map(({ invariantId }) => invariantId)),
    Effect.runPromise,
  );

test("writing a string where the browser parses HTML fails the build", () =>
  expect(
    invariantsOf(`
      node.innerHTML = text;
      node["outerHTML"] = text;
      frame.srcdoc = text;
      node.insertAdjacentHTML("beforeend", text);
      range.createContextualFragment(text);
      node.setHTMLUnsafe(text);
      document.write(text);
    `),
  ).resolves.toStrictEqual(Arr.replicate("plover/dom-sinks/html", HTML_SINKS)));

test("a javascript: address fails the build", () =>
  expect(
    invariantsOf(`
      Link(html, { href: "javascript:void 0" });
      const to = \` JavaScript:alert(1)\`;
    `),
  ).resolves.toStrictEqual(Arr.replicate("plover/dom-sinks/script-url", SCRIPT_URLS)));

test("text, attributes and a stream's write keep building", () =>
  expect(
    invariantsOf(`
      node.textContent = text;
      html.a.attr("href", "https://example.com");
      writer.write(chunk);
      const scheme = "javascript";
    `),
  ).resolves.toStrictEqual([]));
