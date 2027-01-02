import { Array as Arr, Record as Rec, String as Str, pipe } from "effect";

import { SINGLE_UNIT } from "#/arithmetic/index.ts";

import type { PaintReader } from "./paint.ts";

/** @hime5 plover.plover-act.replay.sheets.token-prefix */
const TOKEN_PREFIX = "--ds-";

/** @hime5 plover.plover-act.replay.sheets.scatter */
const SCATTER = {
  light: { step: 0.754877666, from: 0.45, over: 0.4 },
  green: { step: 0.56984029, from: -0.08, over: 0.16 },
  blue: { step: 0.856674883, from: -0.08, over: 0.16 },
} as const;

/** @internal */
export const rulesIn = (rule: CSSRule): readonly CSSRule[] => {
  if (rule instanceof CSSGroupingRule || rule instanceof CSSStyleRule) {
    return [rule, ...pipe([...rule.cssRules], Arr.flatMap(rulesIn))];
  }
  return [rule];
};

/** @internal */
export const rulesOf = (sheets: Iterable<CSSStyleSheet>): readonly CSSRule[] =>
  pipe(
    [...sheets],
    Arr.flatMap(({ cssRules }) => [...cssRules]),
    Arr.flatMap(rulesIn),
  );

const tokensIn = (sheets: Iterable<CSSStyleSheet>): readonly string[] =>
  pipe(
    rulesOf(sheets),
    Arr.flatMap((rule) => {
      if (rule instanceof CSSStyleRule) {
        return [...rule.style];
      }
      return [];
    }),
    Arr.filter(Str.startsWith(TOKEN_PREFIX)),
    Arr.dedupe,
    Arr.sortWith((name) => name, Str.Order),
  );

/** @hime5 plover.plover-act.replay.sheets.sentinel */
const SENTINEL = "rgb(1, 2, 3)";

const isColor = (document: Document, name: string): boolean => {
  const outer = document.createElement("i");
  const inner = document.createElement("i");
  outer.style.color = SENTINEL;
  inner.style.color = `var(${name})`;
  outer.append(inner);
  document.body.append(outer);
  const { color } = getComputedStyle(inner);
  outer.remove();
  return color !== SENTINEL;
};

const scattered = (
  { step, from, over }: Readonly<{ step: number; from: number; over: number }>,
  order: number,
): number => from + ((order * step) % SINGLE_UNIT) * over;

const markerAt = (order: number): string => {
  const light = scattered(SCATTER.light, order);
  const green = scattered(SCATTER.green, order);
  const blue = scattered(SCATTER.blue, order);
  return `oklab(${light} ${green} ${blue})`;
};

/** @internal */
export const markTokens = (
  document: Document,
  paint: PaintReader,
): Readonly<Record<string, string>> =>
  pipe(
    tokensIn(document.styleSheets),
    Arr.filter((name) => isColor(document, name)),
    Arr.map((name, order) => {
      const marker = markerAt(order);
      document.documentElement.style.setProperty(name, marker);
      return [name, paint.color(marker)] as const;
    }),
    Rec.fromEntries,
  );

/** @hime5 plover.plover-act.replay.sheets.font-prefix */
const FONT_PREFIX = "--ds-font-";

/** @internal */
export const fontTokens = (document: Document): Readonly<Record<string, string>> => {
  const probe = document.createElement("i");
  document.body.append(probe);
  const found = pipe(
    tokensIn(document.styleSheets),
    Arr.filter(Str.startsWith(FONT_PREFIX)),
    Arr.map((name) => {
      probe.style.fontFamily = `var(${name})`;
      return [name, getComputedStyle(probe).fontFamily] as const;
    }),
  );
  probe.remove();
  return Rec.fromEntries(found);
};
