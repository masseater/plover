import { Array as Arr, Effect, Number as Num, Option, String as Str, pipe } from "effect";

import { LOWEST_ALLOWED, largest, numberIn } from "#/arithmetic/index.ts";
import { STAGE } from "#/replay/stage.ts";

/**
 * @hime5 plover.plover-act.replay.words.shown
 * @internal
 */
export interface WordsShown extends Pick<DOMRectReadOnly, "left" | "top" | "right" | "bottom"> {
  readonly order: number;
  readonly text: string;
  readonly inside: number;
  readonly large: boolean;
}

/** @hime5 plover.plover-act.replay.words.solid */
const SOLID = 0.98;

/** @hime5 plover.plover-act.replay.words.large */
const LARGE = { plain: 24, bold: 18.6, weight: 700 };

const ancestorsOf = (element: Element): readonly Element[] =>
  Option.match(Option.fromNullOr(element.parentElement), {
    onNone: () => [element],
    onSome: (parent) => [element, ...ancestorsOf(parent)],
  });

const opacityOf = (element: Element): number =>
  pipe(
    ancestorsOf(element),
    Arr.map((own) => Number(getComputedStyle(own).opacity)),
    Num.multiplyAll,
  );

const isLarge = (style: CSSStyleDeclaration): boolean => {
  const size = numberIn(style.fontSize);
  return size >= LARGE.plain || (size >= LARGE.bold && Number(style.fontWeight) >= LARGE.weight);
};

const holdsWords = (element: Element): boolean =>
  pipe(
    [...element.childNodes],
    Arr.some((node) => node instanceof Text && Str.trim(node.data) !== ""),
  );

const overlap = (from: number, to: number, room: number): number =>
  largest([Math.min(to, room) - Math.max(from, LOWEST_ALLOWED)]);

const insideOf = ({ left, top, right, bottom, width, height }: DOMRectReadOnly): number => {
  const { innerWidth, innerHeight } = globalThis;
  return (
    (overlap(left, right, innerWidth) * overlap(top, bottom, innerHeight)) /
    Math.max(width * height, Number.EPSILON)
  );
};

const readable = (element: Element): boolean => {
  const { visibility } = getComputedStyle(element);
  return (
    visibility === "visible" &&
    element.closest('[aria-hidden="true"]') === null &&
    opacityOf(element) > SOLID
  );
};

const textRect = (element: Element): DOMRectReadOnly => {
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect();
};

/** @internal */
export const wordsShown = (document: Document): readonly WordsShown[] =>
  pipe(
    [...document.querySelectorAll(`${STAGE} *`)],
    Arr.filter(holdsWords),
    Arr.map((element, order) => ({ element, order })),
    Arr.filter(({ element }) => readable(element)),
    Arr.map(({ element, order }) => {
      const rect = textRect(element);
      const { left, top, right, bottom } = rect;
      return {
        order,
        text: Str.trim(element.textContent),
        inside: insideOf(rect),
        large: isLarge(getComputedStyle(element)),
        left,
        top,
        right,
        bottom,
      };
    }),
  );

/** @hime5 plover.plover-act.replay.words.unworded */
const UNWORDED = `${STAGE} * { color: transparent !important; text-shadow: none !important; -webkit-text-stroke-color: transparent !important; text-decoration-color: transparent !important; }`;

/** @internal */
export const hideWords = (hidden: boolean): Effect.Effect<void> =>
  Effect.promise(() => new CSSStyleSheet().replace(UNWORDED)).pipe(
    Effect.map((sheet) => {
      const [own] = document.adoptedStyleSheets;
      const kept = Option.fromUndefinedOr(own);
      return Arr.getSomes([kept, Option.liftPredicate(sheet, () => hidden)]);
    }),
    Effect.flatMap((sheets) =>
      Effect.sync(() => {
        document.adoptedStyleSheets = [...sheets];
      }),
    ),
  );

/** @internal */
export const partAt = (document: Document, left: number, top: number): string =>
  Option.match(Option.fromNullOr(document.elementFromPoint(left, top)), {
    onNone: () => "",
    onSome: (found) => found.getAttribute("class") ?? "",
  });
