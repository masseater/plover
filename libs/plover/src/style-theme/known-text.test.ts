import { Array as Arr, Effect, Order } from "effect";
import { expect, test } from "vite-plus/test";

import { charactersOf, textsInHtml, textsInScript } from "./known-text.ts";

const charactersIn = (texts: readonly string[]): string =>
  String.fromCodePoint(...Arr.sort(charactersOf(texts), Order.Number));

test("the characters of a page come from its text and its attributes", () => {
  expect(
    charactersIn(
      textsInHtml('<main><p aria-label="題">本文 &rarr;</p><input placeholder="例"></main>'),
    ),
  ).toBe(" →例文本題");
});

test("the characters of a script come from its strings and templates, not from its names", () =>
  Effect.gen(function* read() {
    const texts = yield* textsInScript(
      'const 変数 = "保存"; /* 注釈 */ export const shown = `件\\u2192`;',
    );

    expect(charactersIn(texts)).toBe("→件保存");
  }).pipe(Effect.runPromise));

test("a character that a style shows in upper case is known in both cases", () => {
  expect(charactersIn(["aß", "\n"])).toBe("ASaß");
});
