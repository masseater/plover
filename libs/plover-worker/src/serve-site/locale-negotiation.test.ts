import { Option } from "effect";
import { expect, test } from "vite-plus/test";

import { negotiated } from "./locale-negotiation.ts";

/** @hime5 plover.locale-negotiation.test.i18n */
const i18n = { locales: ["ja", "en", "ko"], defaultLocale: "ja" } as const;

/** @hime5 plover.locale-negotiation.test.nothing */
const nothing = { query: Option.none(), cookie: Option.none(), acceptLanguage: Option.none() };

test("the query wins over the cookie, which wins over Accept-Language", () => {
  expect(
    negotiated(i18n, {
      query: Option.some("en"),
      cookie: Option.some("ja"),
      acceptLanguage: Option.some("ja"),
    }),
  ).toBe("en");
  expect(negotiated(i18n, { ...nothing, cookie: Option.some("en") })).toBe("en");
});

test("Accept-Language is read by weight and primary subtag", () => {
  expect(
    negotiated(i18n, {
      ...nothing,
      acceptLanguage: Option.some("fr;q=0.9, en-US;q=0.8, ja;q=0.1"),
    }),
  ).toBe("en");
});

test("a language the person marks as not acceptable is not chosen", () => {
  expect(negotiated(i18n, { ...nothing, acceptLanguage: Option.some("en;q=0, ko;q=0.2") })).toBe(
    "ko",
  );
  expect(negotiated(i18n, { ...nothing, acceptLanguage: Option.some("en;q=0") })).toBe("ja");
});

test("unknown locales fall back to the default, and the pseudo locale is always known", () => {
  expect(negotiated(i18n, { ...nothing, query: Option.some("de") })).toBe("ja");
  expect(negotiated(i18n, { ...nothing, query: Option.some("x-pseudo") })).toBe("x-pseudo");
});
