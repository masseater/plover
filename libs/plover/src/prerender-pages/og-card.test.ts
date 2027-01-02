import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import { assert, property, string } from "fast-check";
import type { Font } from "fontkitten";
import { expect, test } from "vite-plus/test";

import { nodeServices } from "#/node-files/index.ts";

import { cardFont, linesOf, widthOf } from "./og-card.ts";

/** @hime5 plover.og-card.test.size */
const SIZE = 64;

/** @hime5 plover.og-card.test.room */
const ROOM = 1008;

/** @hime5 plover.og-card.test.most-lines */
const MOST_LINES = 3;

/** @hime5 plover.og-card.test.times */
const TIMES = 10;

const withFont = (check: (font: Font) => void | Promise<void>): Promise<void> =>
  cardFont.pipe(
    Effect.flatMap((font) => Effect.promise(() => Promise.resolve(check(font)))),
    Effect.provide(nodeServices),
    Effect.runPromise,
  );

test("a long title goes on in the next line before it reaches the edge of the image", () =>
  withFont((font) => {
    const lines = linesOf(font, SIZE)("セイキンダンスで再現する表現技法を、映画の例と一緒に見る");

    expect(lines).toStrictEqual(["セイキンダンスで再現する表現技法", "を、映画の例と一緒に見る"]);
  }));

test("a line ends between two words", () =>
  withFont((font) => {
    const lines = linesOf(font, SIZE)("The smallest framework for people and their agents");

    expect(lines).toStrictEqual(["The smallest framework for", "people and their agents"]);
  }));

test("a bracket opens in the line of the word after it", () =>
  withFont((font) => {
    const lines = linesOf(font, SIZE)("絵の中心が空白のまま残された「版画画廊」という絵");

    expect(lines).toStrictEqual(["絵の中心が空白のまま残された", "「版画画廊」という絵"]);
  }));

test("a text that needs more lines than the image has ends with an ellipsis", () =>
  withFont((font) => {
    const lines = linesOf(font, SIZE)(Str.repeat(TIMES)("セイキンダンス"));

    expect(lines).toHaveLength(MOST_LINES);
    expect(Option.exists(Arr.last(lines), Str.endsWith("…"))).toBe(true);
  }));

test("a character the font lacks is left out", () =>
  withFont((font) => {
    expect(linesOf(font, SIZE)("🎉 新着の\nお知らせ")).toStrictEqual(["新着の お知らせ"]);
  }));

test("no text runs past the edge of the image or takes more lines than it has", () =>
  withFont((font) => {
    const width = widthOf(font, SIZE);
    return assert(
      property(string({ unit: "grapheme", maxLength: 200 }), (text) => {
        const lines = linesOf(font, SIZE)(text);
        return (
          lines.length <= MOST_LINES &&
          pipe(
            lines,
            Arr.every((line) => width(line) <= ROOM),
          )
        );
      }),
    );
  }));
