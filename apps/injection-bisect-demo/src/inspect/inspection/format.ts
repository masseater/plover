import { formatNumber } from "@r_masseater/plover";
import type { verbatim } from "@r_masseater/plover";

type LocalizedText = ReturnType<typeof verbatim>;

/** @hime5 injection-bisect-demo.format.dollar-digits */
const DOLLAR_DIGITS = 2;

/** @stability experimental */
export const percent = (ratio: number): LocalizedText =>
  formatNumber(ratio, { style: "percent", maximumFractionDigits: 1 });

/** @stability experimental */
export const dollars = (value: number): LocalizedText =>
  formatNumber(value, {
    style: "currency",
    currency: "USD",
    maximumSignificantDigits: DOLLAR_DIGITS,
  });

/** @stability experimental */
export const count = (value: number): LocalizedText => formatNumber(value);

/** @stability experimental */
export const millis = (value: number): LocalizedText =>
  formatNumber(Math.round(value), { style: "unit", unit: "millisecond", unitDisplay: "narrow" });
