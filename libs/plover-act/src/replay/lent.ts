import { Array as Arr, String as Str, pipe } from "effect";

import { rulesOf } from "./sheets.ts";

/**
 * @hime5 plover.plover-act.replay.lent.prefix
 * @internal
 */
export const LENT = "act-";

/** @hime5 plover.plover-act.replay.lent.attribute */
const ATTRIBUTE = /(?<call>attr\(\s*)(?!act-)(?<name>[\w-]+)/giu;

/** @hime5 plover.plover-act.replay.lent.lent-name */
const LENT_NAME = `$<call>${LENT}$<name>`;

/** @hime5 plover.plover-act.replay.lent.made */
interface Made {
  readonly owner: Element;
  readonly real: Element;
}

/**
 * @hime5 plover.plover-act.replay.lent.lending
 * @internal
 */
export interface Lending {
  readonly stage: Element;
  readonly sheets: readonly CSSStyleSheet[];
  readonly rules: ReadonlySet<CSSRule>;
}

const isUnder = (rule: CSSRule, rules: ReadonlySet<CSSRule>): boolean => {
  if (rules.has(rule)) {
    return true;
  }
  const { parentRule } = rule;
  return parentRule instanceof CSSRule && isUnder(parentRule, rules);
};

const stepsOf = (rule: CSSRule): readonly CSSRule[] => {
  if (rule instanceof CSSKeyframesRule) {
    return [...rule.cssRules];
  }
  return [rule];
};

const isDeclaring = (rule: CSSRule): rule is CSSNestedDeclarations | CSSStyleRule =>
  rule instanceof CSSStyleRule || rule instanceof CSSNestedDeclarations;

const isStep = (rule: CSSRule): rule is CSSKeyframeRule => rule instanceof CSSKeyframeRule;

const stylesUnder = (
  all: readonly CSSRule[],
  rules: ReadonlySet<CSSRule>,
): readonly CSSStyleDeclaration[] => [
  ...pipe(
    all,
    Arr.flatMap(stepsOf),
    Arr.filter(isStep),
    Arr.map(({ style }) => style),
  ),
  ...pipe(
    all,
    Arr.filter(isDeclaring),
    Arr.filter((rule) => isUnder(rule, rules)),
    Arr.map(({ style }) => style),
  ),
];

const namesIn = ({ cssText }: CSSStyleDeclaration): readonly string[] =>
  pipe(
    [...pipe(cssText, Str.matchAll(ATTRIBUTE))],
    Arr.flatMap(({ groups = {} }) => Arr.fromNullishOr(groups["name"])),
  );

const lentIn = Str.replaceAll(ATTRIBUTE, LENT_NAME);

const rewrite = (style: CSSStyleDeclaration): void => {
  for (const property of Arr.fromIterable(style)) {
    const value = style.getPropertyValue(property);
    const lent = lentIn(value);
    if (lent !== value) {
      style.setProperty(property, lent, style.getPropertyPriority(property));
    }
  }
  if (Arr.isReadonlyArrayNonEmpty(namesIn(style))) {
    style.cssText = lentIn(style.cssText);
  }
};

const mirror = (from: Element, to: Element, name: string): void => {
  const lent = `${LENT}${name}`;
  const value = from.getAttribute(name);
  if (typeof value !== "string") {
    to.removeAttribute(lent);
  } else if (to.getAttribute(lent) !== value) {
    to.setAttribute(lent, value);
  }
};

const lend = (stage: Element, made: readonly Made[], names: readonly string[]): void => {
  const reals = new Set(
    pipe(
      made,
      Arr.map(({ real }) => real),
    ),
  );
  const played = pipe(
    [...stage.querySelectorAll("*")],
    Arr.filter((element) => !reals.has(element)),
  );
  for (const name of names) {
    for (const element of played) {
      mirror(element, element, name);
    }
    for (const { owner, real } of made) {
      mirror(owner, real, name);
    }
  }
};

/** @internal */
export const lendAttributes = ({ stage, sheets, rules }: Lending, made: readonly Made[]): void => {
  const styles = stylesUnder(rulesOf(sheets), rules);
  const names = pipe(styles, Arr.flatMap(namesIn), Arr.dedupe);
  if (Arr.isReadonlyArrayEmpty(names)) {
    return;
  }
  for (const style of styles) {
    rewrite(style);
  }
  const lending = (): void => {
    lend(stage, made, names);
  };
  lending();
  new MutationObserver(lending).observe(stage, {
    subtree: true,
    childList: true,
    attributeFilter: pipe(
      names,
      Arr.flatMap((name) => [name, Str.toLowerCase(name)]),
    ),
  });
};
