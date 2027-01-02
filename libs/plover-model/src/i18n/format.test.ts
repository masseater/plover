import { Effect, DateTime } from "effect";
import { expect, test } from "vite-plus/test";

import { formatDateTime, formatList, formatMoney, truncateGraphemes, verbatim } from "./format.ts";
import { PSEUDO_LOCALE, setBrowserLocale } from "./locale.ts";
import type { ShownLocale } from "./locale.ts";

const inLocale =
  (locale: ShownLocale) =>
  <Shown>(shown: () => Shown): Shown =>
    setBrowserLocale(locale).pipe(Effect.map(shown), Effect.runSync);

/** @hime5 plover.format.test.yen */
const YEN = 1500;

/** @hime5 plover.format.test.cents */
const CENTS = 1999;

/** @hime5 plover.format.test.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 plover.format.test.family */
const FAMILY = "👨‍👩‍👧‍👦";

test("money is shown from its minor unit in the currency's own digits", () => {
  expect(inLocale("ja")(() => formatMoney({ amountMinor: YEN, currency: "JPY" }))).toBe("￥1,500");
  expect(inLocale("en")(() => formatMoney({ amountMinor: CENTS, currency: "USD" }))).toBe("$19.99");
});

test("a date is shown in the time zone it is asked for", () => {
  const instant = DateTime.makeUnsafe("2026-01-01T00:30:00Z");
  const shown = inLocale("en")(() =>
    formatDateTime(instant, { timeZone: "Asia/Tokyo", dateStyle: "medium" }),
  );

  expect(shown).toBe("Jan 1, 2026");
  expect(
    inLocale("en")(() =>
      formatDateTime(instant, { timeZone: "America/New_York", dateStyle: "medium" }),
    ),
  ).toBe("Dec 31, 2025");
});

test("truncating never splits a grapheme", () => {
  const text = inLocale("en")(() => verbatim(`${FAMILY}${FAMILY}abc`));

  expect(inLocale("en")(() => truncateGraphemes(text, SINGLE_UNIT))).toBe(`${FAMILY}…`);
});

test("lists join in the locale's words, and the pseudo locale marks data", () => {
  const items = [verbatim("a"), verbatim("b")];

  expect(inLocale("en")(() => formatList(items))).toBe("a and b");
  expect(
    inLocale("ja")(() =>
      formatList([verbatim("一。"), verbatim("二。")], { type: "unit", style: "narrow" }),
    ),
  ).toBe("一。二。");
  expect(inLocale(PSEUDO_LOCALE)(() => verbatim("Ann"))).toBe("[!! Ann !!]");
});
