import { layer } from "@effect/vitest";
import { Effect, Layer, Schema } from "effect";
import { expect } from "vite-plus/test";

import {
  TextSegment,
  isSameText,
  plainText,
  textPut,
  tidied,
  tokenPut,
  wordsPut,
} from "./segments.ts";

/** @hime5 dorvelin.token-input.test.bob */
const BOB = { value: "bob", label: "Bob" };

/** @hime5 dorvelin.token-input.test.written */
const WRITTEN = [
  TextSegment.Words({ text: "Hi " }),
  TextSegment.Token({ token: BOB }),
  TextSegment.Words({ text: " and all" }),
];

layer(Layer.empty)("text segments", (it) => {
  it.effect("puts a token in the place of typed text", () =>
    Effect.sync(() => {
      const typed = [TextSegment.Words({ text: "Hi @bo and all" })];

      expect(tokenPut(typed, { start: 3, end: 6 }, BOB)).toStrictEqual(WRITTEN);
    }),
  );

  it.effect("replaces a token with words", () =>
    Effect.sync(() => {
      const next = wordsPut(WRITTEN, { start: 3, end: 4 }, "you");

      expect(next).toStrictEqual([TextSegment.Words({ text: "Hi you and all" })]);
    }),
  );

  it.effect("puts one space after a pick, whatever follows it", () =>
    Effect.sync(() => {
      const at = { start: 0, end: 2 };

      expect([textPut("/h", at, "/help"), textPut("/h me", at, "/help")]).toStrictEqual([
        "/help ",
        "/help me",
      ]);
    }),
  );

  it.prop("joins words without changing the text", [Schema.String, Schema.String], ([one, two]) => {
    const segments = [TextSegment.Words({ text: one }), TextSegment.Words({ text: two })];

    expect(plainText(tidied(segments))).toBe(one + two);
    expect(isSameText(segments, tidied(segments))).toBe(true);
  });
});
