import { String as Str } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { containingPattern, searchKeyOf, startingPattern } from "./pattern.ts";

/** @hime5 like-pattern.pattern.test.pattern-bytes */
const PATTERN_BYTES = 50;

/** @hime5 like-pattern.pattern.test.utf8 */
const utf8 = new TextEncoder();

const bytesOf = (text: string): number => utf8.encode(text).byteLength;

/** @hime5 like-pattern.pattern.test.long-characters */
const LONG_CHARACTERS = 100;

/** @hime5 like-pattern.pattern.test.fitting-kana */
const FITTING_KANA = 16;

/** @hime5 like-pattern.pattern.test.ascii-before-kana */
const ASCII_BEFORE_KANA = 47;

/** @hime5 like-pattern.pattern.test.long */
const LONG = Str.repeat(LONG_CHARACTERS)("あ");

describe("containingPattern", () => {
  it("短い語はそのまま両側を % で囲む", () => {
    expect(containingPattern("三体")).toBe("%三体%");
  });

  it("長い語は 50 バイトに収まる先頭部分にする", () => {
    expect(bytesOf(containingPattern(LONG))).toBeLessThanOrEqual(PATTERN_BYTES);
    expect(containingPattern(LONG)).toBe(`%${Str.repeat(FITTING_KANA)("あ")}%`);
  });

  it("文字の途中では切らない", () => {
    expect(containingPattern(`${Str.repeat(ASCII_BEFORE_KANA)("a")}あ`)).toBe(
      `%${Str.repeat(ASCII_BEFORE_KANA)("a")}%`,
    );
  });
});

describe("startingPattern", () => {
  it("語の後ろだけを % にする", () => {
    expect(startingPattern("views/")).toBe("views/%");
  });

  it("長い語は 50 バイトに収まる先頭部分にする", () => {
    expect(bytesOf(startingPattern(LONG))).toBeLessThanOrEqual(PATTERN_BYTES);
  });
});

describe("searchKeyOf", () => {
  it("% と _ を全角に置き換える", () => {
    expect(searchKeyOf("100%_a")).toBe("100％＿a");
  });

  it("パターンの語にも同じ置き換えをする", () => {
    expect(containingPattern("%")).toBe("%％%");
    expect(startingPattern("a_")).toBe("a＿%");
  });
});
