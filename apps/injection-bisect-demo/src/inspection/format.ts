/** @hime5 injection-bisect-demo.format.percent */
export const PERCENT = new Intl.NumberFormat("ja-JP", {
  style: "percent",
  maximumFractionDigits: 1,
});

/** @hime5 injection-bisect-demo.format.dollars */
export const DOLLARS = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumSignificantDigits: 2,
});

/** @hime5 injection-bisect-demo.format.count */
export const COUNT = new Intl.NumberFormat("ja-JP");
