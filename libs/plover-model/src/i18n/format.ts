import { Array as Arr, DateTime, Option, Schema, pipe } from "effect";

import { currentLocale, PSEUDO_LOCALE } from "./locale.ts";
import type { Bcp47Locale } from "./locale.ts";
import { localizedText } from "./localized-text.ts";
import type { LocalizedText } from "./localized-text.ts";
import { markedOf } from "./pseudo.ts";

/** @hime5 plover.format.currencies */
const CURRENCIES: ReadonlySet<string> = new Set(Intl.supportedValuesOf("currency"));

/**
 * @hime5 plover.format.currency-code
 * @stability experimental
 */
export const CurrencyCode = Schema.String.check(
  Schema.makeFilter((code: string) => CURRENCIES.has(code), {
    identifier: "CurrencyCode",
    description: "an ISO 4217 currency code that Intl knows, such as JPY or USD",
  }),
);

/** @stability experimental */
export const currencyCodeSchema = (): typeof CurrencyCode => CurrencyCode;

/**
 * @hime5 plover.format.money
 * @stability experimental
 */
export const Money = Schema.Struct({ amountMinor: Schema.Int, currency: CurrencyCode });

/** @stability experimental */
export const moneySchema = (): typeof Money => Money;

/** @hime5 plover.format.fallback */
const FALLBACK: Bcp47Locale = "en";

/** @hime5 plover.format.no-digits */
const NO_DIGITS = 0;

/** @hime5 plover.format.minor-unit-base */
const MINOR_UNIT_BASE = 10;

const formattingLocale = (): string =>
  pipe(
    currentLocale(),
    Option.filter((locale) => locale !== PSEUDO_LOCALE),
    Option.getOrElse((): string => FALLBACK),
  );

/** @stability experimental */
export const verbatim = (text: string): LocalizedText => {
  if (Option.contains(currentLocale(), PSEUDO_LOCALE)) {
    return localizedText(markedOf(text));
  }
  return localizedText(text);
};

/** @stability experimental */
export const formatMoney = (money: typeof Money.Type): LocalizedText => {
  const format = new Intl.NumberFormat(formattingLocale(), {
    style: "currency",
    currency: money.currency,
  });
  const digits = format.resolvedOptions().maximumFractionDigits ?? NO_DIGITS;
  return verbatim(format.format(money.amountMinor / MINOR_UNIT_BASE ** digits));
};

/**
 * @hime5 plover.format.date-time-options
 * @stability experimental
 */
export interface DateTimeOptions {
  readonly timeZone: string;
  readonly dateStyle?: Intl.DateTimeFormatOptions["dateStyle"];
  readonly timeStyle?: Intl.DateTimeFormatOptions["timeStyle"];
  readonly year?: Intl.DateTimeFormatOptions["year"];
  readonly month?: Intl.DateTimeFormatOptions["month"];
  readonly day?: Intl.DateTimeFormatOptions["day"];
  readonly weekday?: Intl.DateTimeFormatOptions["weekday"];
  readonly hour?: Intl.DateTimeFormatOptions["hour"];
  readonly minute?: Intl.DateTimeFormatOptions["minute"];
}

/** @stability experimental */
export const formatDateTime = (utc: DateTime.Utc, options: DateTimeOptions): LocalizedText =>
  verbatim(
    new Intl.DateTimeFormat(formattingLocale(), options).format(DateTime.toEpochMillis(utc)),
  );

/** @stability experimental */
export const formatNumber = (
  value: number,
  options: Intl.NumberFormatOptions = {},
): LocalizedText => verbatim(new Intl.NumberFormat(formattingLocale(), options).format(value));

/** @stability experimental */
export const formatRelative = (delta: number, unit: Intl.RelativeTimeFormatUnit): LocalizedText => {
  const format = new Intl.RelativeTimeFormat(formattingLocale(), { numeric: "auto" });
  return verbatim(format.format(delta, unit));
};

/** @stability experimental */
export const formatList = (
  items: readonly LocalizedText[],
  options: Intl.ListFormatOptions = {},
): LocalizedText => verbatim(new Intl.ListFormat(formattingLocale(), options).format(items));

/** @hime5 plover.format.ellipsis */
const ELLIPSIS = "…";

/** @stability experimental */
export const truncateGraphemes = (text: LocalizedText, maxGraphemes: number): LocalizedText => {
  const segmenter = new Intl.Segmenter(formattingLocale(), { granularity: "grapheme" });
  const segments = pipe(
    Arr.fromIterable(segmenter.segment(text)),
    Arr.map(({ segment }) => segment),
  );
  if (segments.length <= maxGraphemes) {
    return text;
  }
  return localizedText(`${pipe(segments, Arr.take(maxGraphemes), Arr.join(""))}${ELLIPSIS}`);
};
