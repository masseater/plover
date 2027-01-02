import { Array as Arr, String as Str, pipe } from "effect";

import { NO_ENTRIES } from "#/arithmetic/index.ts";
import type { Problem } from "#/take/index.ts";

import { lendAttributes } from "./lent.ts";
import { rulesOf } from "./sheets.ts";
import type { Sighting } from "./watched.ts";

/** @hime5 plover.plover-act.replay.pseudo.places */
const PLACES = [
  { pseudo: "::before", tag: "act-before", where: "afterbegin" },
  { pseudo: "::after", tag: "act-after", where: "beforeend" },
] as const;

/** @hime5 plover.plover-act.replay.pseudo.absent */
const ABSENT: ReadonlySet<string> = new Set(["none", "normal"]);

/** @hime5 plover.plover-act.replay.pseudo.quoted */
const QUOTED = /^"(?<words>(?:[^"\\]|\\.)*)"(?: \/ .*)?$/su;

/** @hime5 plover.plover-act.replay.pseudo.escape */
const ESCAPE = /\\(?<character>.)/gsu;

/** @hime5 plover.plover-act.replay.pseudo.letter */
const LETTER = /\p{L}/u;

type Place = (typeof PLACES)[number];

const wordsOf = (content: string): string =>
  pipe(content, Str.replace(QUOTED, "$<words>"), Str.replaceAll(ESCAPE, "$<character>"));

const partOf = (element: Element): string => element.getAttribute("class") ?? element.localName;

const problemOf = (element: Element, content: string): readonly Problem[] => {
  const part = partOf(element);
  if (!QUOTED.test(content)) {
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

/** @hime5 plover.plover-act.replay.pseudo.grown */
interface Grown {
  readonly owner: Element;
  readonly real: Element;
  readonly content: string;
  readonly problems: readonly Problem[];
}

const isMade = ({ localName }: Element): boolean =>
  pipe(
    PLACES,
    Arr.some(({ tag }) => tag === localName),
  );

const written = (
  stage: Element,
  { pseudo }: Place,
): readonly Readonly<{ element: Element; content: string }>[] =>
  pipe(
    [...stage.querySelectorAll("*")],
    Arr.filter((element) => !isMade(element)),
    Arr.map((element) => ({ element, content: getComputedStyle(element, pseudo).content })),
    Arr.filter(({ content }) => !ABSENT.has(content)),
  );

const grownAt =
  (stage: Element) =>
  (place: Place): readonly Grown[] =>
    pipe(
      written(stage, place),
      Arr.map(({ element, content }) => {
        const real = stage.ownerDocument.createElement(place.tag);
        real.setAttribute("aria-hidden", "true");
        real.textContent = wordsOf(content);
        element.insertAdjacentElement(place.where, real);
        return { owner: element, real, content, problems: problemOf(element, content) };
      }),
    );

/** @hime5 plover.plover-act.replay.pseudo.without */
const WITHOUT_REAL = ":not(act-before, act-after, :has(> TAG))";

/** @hime5 plover.plover-act.replay.pseudo.bare */
const BARE = /(?<=^|[\s,(>+~])(?=::(?:before|after))/gu;

const rewritten = (selector: string): string => {
  let real = pipe(selector, Str.replaceAll(BARE, "*"));
  let late = real;
  for (const { pseudo, tag } of PLACES) {
    const without = Str.replace("TAG", tag)(WITHOUT_REAL);
    real = pipe(real, Str.replaceAll(pseudo, ` > ${tag}`));
    late = pipe(late, Str.replaceAll(pseudo, `${without}${pseudo}`));
  }
  if (late === selector) {
    return selector;
  }
  return `${real}, ${late}`;
};

const rewriteRules = (sheets: readonly CSSStyleSheet[]): ReadonlySet<CSSRule> => {
  const pseudoRules = new Set<CSSRule>();
  for (const rule of rulesOf(sheets)) {
    if (rule instanceof CSSStyleRule) {
      const selector = rewritten(rule.selectorText);
      if (selector !== rule.selectorText) {
        rule.selectorText = selector;
        pseudoRules.add(rule);
      }
    }
  }
  return pseudoRules;
};

const lateAt =
  (stage: Element) =>
  (place: Place): Sighting => ({
    isSeen: () => Arr.isReadonlyArrayNonEmpty(written(stage, place)),
    problem: {
      part: "act",
      what: `A ${place.pseudo} appears during the act. Give it its content from the start, and change its opacity or visibility instead`,
    },
  });

const isChanged = ({ real, content }: Grown): boolean => getComputedStyle(real).content !== content;

const changedIn = (grown: Grown): Sighting => ({
  isSeen: () => isChanged(grown),
  problem: {
    part: partOf(grown.owner),
    what: "The content of its pseudo-element changes during the act. Put the words or shapes in view, and switch their visibility instead",
  },
});

const unmatchedIn = ({ owner }: Grown): Problem => ({
  part: partOf(owner),
  what: "The rule of its pseudo-element no longer matches once an element takes its place, as with :empty or :last-child. Put the words or shapes in view",
});

/**
 * @hime5 plover.plover-act.replay.pseudo.materialized
 * @internal
 */
export interface Materialized {
  readonly problems: readonly Problem[];
  readonly sightings: readonly Sighting[];
}

const checked = (grown: readonly Grown[]): Materialized => {
  const unmatchedGrown = pipe(grown, Arr.filter(isChanged));
  const unmatched = new Set(unmatchedGrown);
  const matched = pipe(
    grown,
    Arr.filter((made) => !unmatched.has(made)),
  );
  return {
    problems: pipe(unmatchedGrown, Arr.map(unmatchedIn)),
    sightings: pipe(matched, Arr.map(changedIn)),
  };
};

/** @internal */
export const materializePseudo = (
  stage: Element,
  sheets: readonly CSSStyleSheet[],
): Materialized => {
  const grown = pipe(PLACES, Arr.flatMap(grownAt(stage)));
  const unreadable = pipe(
    grown,
    Arr.flatMap(({ problems }) => problems),
  );
  const rules = rewriteRules(sheets);
  if (rules.size === NO_ENTRIES) {
    return { problems: unreadable, sightings: [] };
  }
  lendAttributes({ stage, sheets, rules }, grown);
  const { problems, sightings } = checked(grown);
  return {
    problems: [...unreadable, ...problems],
    sightings: [...pipe(PLACES, Arr.map(lateAt(stage))), ...sightings],
  };
};
