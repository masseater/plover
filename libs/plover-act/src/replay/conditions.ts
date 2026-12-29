import {
  Array as Arr,
  Effect,
  Option,
  Predicate,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";

import type { Problem } from "#/take/index.ts";

import { rulesIn, rulesOf } from "./sheets.ts";
import type { Seek, Theater } from "./theater.ts";

/** @hime5 plover.plover-act.replay.conditions.sizing */
const SIZING =
  /\b(?:(?:min-|max-)?(?:width|height|inline-size|block-size|aspect-ratio)|orientation|portrait|landscape|only|screen|all|and|or|not|calc|min|max|clamp)\b|[\d.]+(?:[a-z]+|%)?/gu;

/** @hime5 plover.plover-act.replay.conditions.word */
const WORD = /[a-z]/iu;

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

/** @hime5 plover.plover-act.replay.conditions.state */
const STATE = /:(?:hover|active|focus(?:-within|-visible)?)\b/gu;

const inAnyState = (selector: string): readonly string[] => [
  selector,
  pipe(selector, Str.replaceAll(STATE, ":is(*)")),
];

/** @hime5 plover.plover-act.replay.conditions.asked */
interface Asked {
  readonly condition: string;
  readonly selectors: readonly string[];
}

const askedBeyondSize = (sheets: readonly CSSStyleSheet[]): readonly Asked[] =>
  pipe(
    rulesOf(sheets),
    Arr.flatMap((rule) => {
      const selectors = pipe(selectorsUnder(rule), Arr.flatMap(inAnyState));
      return pipe(
        conditionOf(rule),
        Arr.filter((condition) => !isAboutSize(condition)),
        Arr.map((condition) => ({ condition, selectors })),
      );
    }),
  );

/**
 * @hime5 plover.plover-act.replay.conditions.watched
 * @internal
 */
export interface Watched {
  readonly theater: Theater;
  readonly problems: () => readonly Problem[];
}

/** @internal */
export const watched = (theater: Theater, sheets: readonly CSSStyleSheet[]): Watched => {
  const asked = askedBeyondSize(sheets);
  const met = new Set<Asked>();
  const isOnStage = (selector: string): boolean =>
    Predicate.isNotNull(theater.stage.querySelector(selector));
  const look = Effect.sync(() => {
    for (const ask of asked) {
      if (!met.has(ask) && pipe(ask.selectors, Arr.some(isOnStage))) {
        met.add(ask);
      }
    }
  });
  const problemsMet = (): readonly Problem[] =>
    pipe(
      asked,
      Arr.filter((ask) => met.has(ask)),
      Arr.map(({ condition }) => ({
        part: "act",
        what: `Its CSS asks for ${condition}, and an act can ask only for the size of the screen. Colors of the theme follow light and dark by themselves`,
      })),
    );
  const seek: Seek = (part) => theater.seek(part).pipe(Effect.andThen(look));
  return { theater: { ...theater, seek }, problems: problemsMet };
};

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
