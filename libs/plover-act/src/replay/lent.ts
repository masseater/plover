import { Predicate, Array as Arr, String as Str, pipe } from "effect";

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

/** @hime5 plover.plover-act.replay.lent.borrower */
interface Borrower {
  readonly from: Element;
  readonly to: Element;
}

const borrowersOf = (stage: Element, made: readonly Made[]): readonly Borrower[] => {
  const reals = new Set(
    pipe(
      made,
      Arr.map(({ real }) => real),
    ),
  );
  const played = pipe(
    [...stage.querySelectorAll("*")],
    Arr.filter((element) => !reals.has(element)),
    Arr.map((element) => ({ from: element, to: element })),
  );
  const grown = pipe(
    made,
    Arr.map(({ owner, real }) => ({ from: owner, to: real })),
  );
  return [...played, ...grown];
};

const rewritten = (style: CSSStyleDeclaration): CSSStyleDeclaration => {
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
  return style;
};

const mirrored = ({ from, to }: Borrower, name: string): Element => {
  const lent = `${LENT}${name}`;
  const value = from.getAttribute(name);
  if (!Predicate.isString(value)) {
    to.removeAttribute(lent);
  } else if (to.getAttribute(lent) !== value) {
    to.setAttribute(lent, value);
  }
  return to;
};

/** @internal */
export const lendAttributes = (
  { stage, sheets, rules }: Lending,
  made: readonly Made[],
): readonly string[] => {
  const styles = stylesUnder(rulesOf(sheets), rules);
  const names = pipe(styles, Arr.flatMap(namesIn), Arr.dedupe);
  if (Arr.isReadonlyArrayEmpty(names)) {
    return names;
  }
  for (const style of styles) {
    rewritten(style);
  }
  const lending = (): void => {
    for (const borrower of borrowersOf(stage, made)) {
      for (const name of names) {
        mirrored(borrower, name);
      }
    }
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
  return names;
};
