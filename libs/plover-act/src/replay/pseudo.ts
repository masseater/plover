import { Array as Arr, String as Str, pipe } from "effect";

import type { Problem } from "#/take/index.ts";

/** @hime5 plover.plover-act.replay.pseudo.places */
const PLACES = [
  { pseudo: "::before", tag: "act-before", where: "afterbegin" },
  { pseudo: "::after", tag: "act-after", where: "beforeend" },
] as const;

/** @hime5 plover.plover-act.replay.pseudo.absent */
const ABSENT: ReadonlySet<string> = new Set(["none", "normal"]);

/** @hime5 plover.plover-act.replay.pseudo.quote */
const QUOTE = '"';

/** @hime5 plover.plover-act.replay.pseudo.letter */
const LETTER = /\p{L}/u;

type Place = (typeof PLACES)[number];

const isQuoted = (content: string): boolean =>
  Str.startsWith(QUOTE)(content) && Str.endsWith(QUOTE)(content);

const wordsOf = (content: string): string => Str.slice(QUOTE.length, -QUOTE.length)(content);

const problemOf = (element: Element, content: string): readonly Problem[] => {
  const part = element.getAttribute("class") ?? element.localName;
  if (!isQuoted(content)) {
    return [
      {
        part,
        what: `Its pseudo-element has content: ${content}, which cannot be read. Use a string, or put an element in view`,
      },
    ];
  }
  if (LETTER.test(wordsOf(content))) {
    return [
      {
        part,
        what: `The words "${wordsOf(content)}" in a pseudo-element cannot be translated. Put them in view`,
      },
    ];
  }
  return [];
};

const grown = (elements: readonly Element[], place: Place): readonly Problem[] =>
  pipe(
    elements,
    Arr.map((element) => ({ element, content: getComputedStyle(element, place.pseudo).content })),
    Arr.filter(({ content }) => !ABSENT.has(content)),
    Arr.flatMap(({ element, content }) => {
      const real = document.createElement(place.tag);
      real.setAttribute("aria-hidden", "true");
      real.textContent = wordsOf(content);
      element.insertAdjacentElement(place.where, real);
      return problemOf(element, content);
    }),
  );

const rewritten = (selector: string): string => {
  let made = selector;
  for (const { pseudo, tag } of PLACES) {
    made = pipe(made, Str.replaceAll(pseudo, ` > ${tag}`));
  }
  return made;
};

const rulesIn = (rule: CSSRule): readonly CSSRule[] => {
  if (rule instanceof CSSGroupingRule || rule instanceof CSSStyleRule) {
    return [rule, ...pipe([...rule.cssRules], Arr.flatMap(rulesIn))];
  }
  return [rule];
};

const rewriteRules = (rules: CSSRuleList): void => {
  for (const rule of pipe([...rules], Arr.flatMap(rulesIn))) {
    if (rule instanceof CSSStyleRule) {
      rule.selectorText = rewritten(rule.selectorText);
    }
  }
};

/** @internal */
export const materializePseudo = (
  stage: Element,
  sheets: readonly CSSStyleSheet[],
): readonly Problem[] => {
  const elements = [...stage.querySelectorAll("*")];
  const problems = pipe(
    PLACES,
    Arr.flatMap((place) => grown(elements, place)),
  );
  for (const sheet of sheets) {
    rewriteRules(sheet.cssRules);
  }
  return problems;
};
