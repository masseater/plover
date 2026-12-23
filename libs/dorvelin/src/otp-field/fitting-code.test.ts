import { layer } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { expect } from "vite-plus/test";

import { fittingCode } from "./index.ts";

/** @hime5 dorvelin.otp-field.test.rows */
const ROWS = [
  { text: "1f-a2 zz", pattern: "[0-9a-f]", code: "1fa2" },
  { text: "123 456", pattern: String.raw`\d`, code: "123456" },
];

layer(Layer.empty)("fitting code", (it) => {
  it.effect.each(ROWS)("keeps $code of '$text'", ({ text, pattern, code }) =>
    Effect.sync(() => {
      expect(fittingCode(text, pattern)).toBe(code);
    }),
  );
});
