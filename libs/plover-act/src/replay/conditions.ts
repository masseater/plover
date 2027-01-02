import { Array as Arr, Option, Predicate, Record as Rec, String as Str, pipe } from "effect";

import { AFTER_HEAD } from "#/arithmetic/index.ts";

import { rulesIn, rulesOf } from "./sheets.ts";
import type { Sighting } from "./watched.ts";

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

const rulesUnder = (rule: CSSRule): readonly CSSRule[] => pipe(rulesIn(rule), Arr.drop(AFTER_HEAD));

const selectorsUnder = (rule: CSSRule): readonly string[] =>
  Option.match(styleAbove(rule), {
    onSome: (selector) => [selector],
    onNone: () => pipe(rulesUnder(rule), Arr.map(selectorOf), Arr.getSomes),
  });

const animationsUnder = (rule: CSSRule): readonly string[] =>
  pipe(
    rulesUnder(rule),
    Arr.flatMap((under) => {
      if (under instanceof CSSKeyframesRule) {
        return [under.name];
      }
      return [];
    }),
  );

/** @hime5 plover.plover-act.replay.conditions.state */
const STATE = /:(?:hover|active|focus(?:-within|-visible)?)\b/gu;

/** @hime5 plover.plover-act.replay.conditions.pseudo-element */
const PSEUDO_ELEMENT = /::[\w-]+(?:\([^)]*\))?/gu;

const inAnyState = (selector: string): readonly string[] => {
  const owner = pipe(selector, Str.replaceAll(PSEUDO_ELEMENT, ":is(*)"));
  return [owner, pipe(owner, Str.replaceAll(STATE, ":is(*)"))];
};

const isStyled = (stage: Element, selector: string): boolean =>
  Predicate.isNotNull(stage.closest(selector)) ||
  Predicate.isNotNull(stage.querySelector(selector));

const playsIn = (stage: Element): ReadonlySet<string> =>
  new Set(
    pipe(
      [stage, ...stage.querySelectorAll("*")],
      Arr.flatMap((element) => pipe(getComputedStyle(element).animationName, Str.split(", "))),
    ),
  );

/** @internal */
export const conditionsAsked = (
  stage: Element,
  sheets: readonly CSSStyleSheet[],
): readonly Sighting[] =>
  pipe(
    rulesOf(sheets),
    Arr.flatMap((rule) => {
      const selectors = pipe(selectorsUnder(rule), Arr.flatMap(inAnyState));
      const animations = animationsUnder(rule);
      const isSeen = (): boolean =>
        pipe(
          selectors,
          Arr.some((selector) => isStyled(stage, selector)),
        ) ||
        (Arr.isReadonlyArrayNonEmpty(animations) &&
          pipe(
            animations,
            Arr.some((name) => playsIn(stage).has(name)),
          ));
      return pipe(
        conditionOf(rule),
        Arr.filter((condition) => !isAboutSize(condition)),
        Arr.map((condition) => ({
          isSeen,
          problem: {
            part: "act",
            what: `Its CSS asks for ${condition}, and an act can ask only for the size of the screen. Colors of the theme follow light and dark by themselves`,
          },
        })),
      );
    }),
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
