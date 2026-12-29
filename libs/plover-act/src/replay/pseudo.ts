import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { Problem } from "#/take/index.ts";

import { rulesOf } from "./sheets.ts";
import type { Sighting } from "./watched.ts";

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

const partOf = (element: Element): string => element.getAttribute("class") ?? element.localName;

const problemOf = (element: Element, content: string): readonly Problem[] => {
  const part = partOf(element);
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

/** @hime5 plover.plover-act.replay.pseudo.grown */
interface Grown {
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
        const real = document.createElement(place.tag);
        real.setAttribute("aria-hidden", "true");
        real.textContent = wordsOf(content);
        element.insertAdjacentElement(place.where, real);
        return { real, content, problems: problemOf(element, content) };
      }),
    );

/** @hime5 plover.plover-act.replay.pseudo.without */
const WITHOUT_REAL = ":not(act-before, act-after, :has(> TAG))";

const rewritten = (selector: string): string => {
  let real = selector;
  let late = selector;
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

const rewriteRules = (sheets: readonly CSSStyleSheet[]): boolean => {
  let isUsed = false;
  for (const rule of rulesOf(sheets)) {
    if (rule instanceof CSSStyleRule) {
      const selector = rewritten(rule.selectorText);
      isUsed ||= selector !== rule.selectorText;
      rule.selectorText = selector;
    }
  }
  return isUsed;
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

const changedIn = ({ real, content }: Grown): Sighting => ({
  isSeen: () => getComputedStyle(real).content !== content,
  problem: {
    part: pipe(
      Option.fromNullOr(real.parentElement),
      Option.map(partOf),
      Option.getOrElse(() => real.localName),
    ),
    what: "The content of its pseudo-element changes during the act. Put the words or shapes in view, and switch their visibility instead",
  },
});

/**
 * @hime5 plover.plover-act.replay.pseudo.materialized
 * @internal
 */
export interface Materialized {
  readonly problems: readonly Problem[];
  readonly sightings: readonly Sighting[];
}

/** @internal */
export const materializePseudo = (
  stage: Element,
  sheets: readonly CSSStyleSheet[],
): Materialized => {
  const grown = pipe(PLACES, Arr.flatMap(grownAt(stage)));
  const problems = pipe(
    grown,
    Arr.flatMap((made) => made.problems),
  );
  if (!rewriteRules(sheets)) {
    return { problems, sightings: [] };
  }
  const late = pipe(PLACES, Arr.map(lateAt(stage)));
  return { problems, sightings: [...late, ...pipe(grown, Arr.map(changedIn))] };
};
