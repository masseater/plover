import { Array as Arr, Option, Predicate, Record as Rec, String as Str, pipe } from "effect";

import { ONE } from "#/arithmetic/index.ts";
import type { Problem } from "#/take/index.ts";

import type { PaintReader } from "./paint.ts";

/** @hime5 plover.plover-act.replay.sheets.token-prefix */
const TOKEN_PREFIX = "--ds-";

/** @hime5 plover.plover-act.replay.sheets.sizing */
const SIZING =
  /\b(?:(?:min-|max-)?(?:width|height|inline-size|block-size|aspect-ratio)|orientation|portrait|landscape|only|screen|all|and|or|not|calc|min|max|clamp)\b|[\d.]+(?:[a-z]+|%)?/gu;

/** @hime5 plover.plover-act.replay.sheets.word */
const WORD = /[a-z]/iu;

/** @hime5 plover.plover-act.replay.sheets.scatter */
const SCATTER = {
  light: { step: 0.754877666, from: 0.45, over: 0.4 },
  green: { step: 0.56984029, from: -0.08, over: 0.16 },
  blue: { step: 0.856674883, from: -0.08, over: 0.16 },
} as const;

const rulesIn = (rule: CSSRule): readonly CSSRule[] => {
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

const conditionOf = (rule: CSSRule): readonly string[] => {
  if (rule instanceof CSSContainerRule) {
    return [rule.containerQuery];
  }
  if (rule instanceof CSSMediaRule) {
    return [rule.conditionText];
  }
  return [];
};

const asMedia = (condition: string): string =>
  pipe(
    condition,
    Str.replaceAll("inline-size", "width"),
    Str.replaceAll("block-size", "height"),
    Str.replaceAll("only screen and ", ""),
    Str.replaceAll("screen and ", ""),
    Str.replaceAll(", ", " or "),
  );

const selectorOf = (rule: CSSRule): Option.Option<string> => {
  if (rule instanceof CSSStyleRule) {
    return Option.some(rule.selectorText);
  }
  return Option.none();
};

const isAboutSize = (condition: string): boolean =>
  !WORD.test(pipe(condition, Str.replaceAll(SIZING, "")));

const styleAbove = (rule: CSSRule): Option.Option<string> =>
  pipe(
    Option.fromNullOr(rule.parentRule),
    Option.flatMap((parent) =>
      pipe(
        styleAbove(parent),
        Option.orElse(() => selectorOf(parent)),
      ),
    ),
  );

const selectorsUnder = (rule: CSSRule): readonly string[] =>
  Option.match(styleAbove(rule), {
    onSome: (selector) => [selector],
    onNone: () => pipe(rulesIn(rule), Arr.map(selectorOf), Arr.getSomes),
  });

/** @internal */
export const conditionProblems = (
  stage: Element,
  sheets: readonly CSSStyleSheet[],
): readonly Problem[] =>
  pipe(
    rulesOf(sheets),
    Arr.filter((rule) =>
      pipe(
        selectorsUnder(rule),
        Arr.some((selector) => Predicate.isNotNull(stage.querySelector(selector))),
      ),
    ),
    Arr.flatMap(conditionOf),
    Arr.filter((condition) => !isAboutSize(condition)),
    Arr.map((condition) => ({
      part: "act",
      what: `Its CSS asks for ${condition}, and an act can ask only for the size of the screen. Colors of the theme follow light and dark by themselves`,
    })),
  );

/** @internal */
export const conditionsHeld = (
  sheets: readonly CSSStyleSheet[],
): Readonly<Record<string, boolean>> =>
  pipe(
    rulesOf(sheets),
    Arr.flatMap(conditionOf),
    Arr.filter(isAboutSize),
    Arr.map(asMedia),
    Arr.map((condition) => [condition, globalThis.matchMedia(condition).matches] as const),
    Rec.fromEntries,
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

const isColor = (name: string): boolean => {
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
): number => from + ((order * step) % ONE) * over;

const markerAt = (order: number): string => {
  const light = scattered(SCATTER.light, order);
  const green = scattered(SCATTER.green, order);
  const blue = scattered(SCATTER.blue, order);
  return `oklab(${light} ${green} ${blue})`;
};

/** @internal */
export const markTokens = (paint: PaintReader): Readonly<Record<string, string>> =>
  pipe(
    tokensIn(document.styleSheets),
    Arr.filter(isColor),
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
export const fontTokens = (): Readonly<Record<string, string>> => {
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
