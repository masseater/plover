import { layer } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { expect } from "vite-plus/test";

import { fits, fittingCode } from "./fitting-code.ts";

/** @hime5 dorvelin.otp-field.test.rows */
const ROWS = [
  { text: "1f-a2 zz", pattern: "[0-9a-f]", code: "1fa2" },
  { text: "123 456", pattern: String.raw`\d`, code: "123456" },
];

/** @hime5 dorvelin.otp-field.test.codes */
const CODES = [
  { code: "1234", shape: { length: 4 }, fit: true },
  { code: "12a4", shape: { length: 4 }, fit: false },
  { code: "12345", shape: { length: 4 }, fit: false },
  { code: "12a4", shape: { length: 4, validationType: "alphanumeric" }, fit: true },
  { code: "12-4", shape: { length: 4, validationType: "none" }, fit: true },
  { code: "12 4", shape: { length: 4, validationType: "none" }, fit: false },
  { code: "1fa2", shape: { length: 4, pattern: "[0-9a-f]" }, fit: true },
  { code: "1za2", shape: { length: 4, pattern: "[0-9a-f]" }, fit: false },
] as const;

layer(Layer.empty)("fitting code", (it) => {
  it.effect.each(ROWS)("keeps $code of '$text'", ({ text, pattern, code }) =>
    Effect.sync(() => {
      expect(fittingCode(text, pattern)).toBe(code);
    }),
  );

  it.effect.each(CODES)("$code fits $shape: $fit", ({ code, shape, fit }) =>
    Effect.sync(() => {
      expect(fits(code, shape)).toBe(fit);
    }),
  );
});
