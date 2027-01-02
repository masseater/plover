import type { ActNode } from "@r_masseater/plover-ui/act";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import { NO_ENTRIES, PLACE_STEP } from "#/arithmetic/index.ts";
import { LENT } from "#/replay/lent.ts";
import type { PaintReader } from "#/replay/paint.ts";
import type { Part, Problem } from "#/take/index.ts";

/** @hime5 plover.plover-act.replay.cast.words */
interface Words {
  readonly text: () => string;
  readonly range: () => Range;
}

/**
 * @hime5 plover.plover-act.replay.cast.actor
 * @internal
 */
export interface Actor {
  readonly kind: Part["kind"];
  readonly element: Element;
  readonly parent: number;
  readonly words: Option.Option<Words>;
  readonly wording: () => string;
}

/**
 * @hime5 plover.plover-act.replay.cast.top
 * @internal
 */
export const TOP = -1;

/** @hime5 plover.plover-act.replay.cast.opaque */
const OPAQUE = "canvas, video, audio, iframe, object, embed";

/** @hime5 plover.plover-act.replay.cast.operated */
const OPERATED =
  "a, button, input, select, textarea, summary, label, [tabindex], [contenteditable]";

/** @hime5 plover.plover-act.replay.cast.look-attributes */
const LOOK_ATTRIBUTES: ReadonlySet<string> = new Set(["class", "style", "id"]);

/** @hime5 plover.plover-act.replay.cast.svg-namespace */
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** @hime5 plover.plover-act.replay.cast.drawn-paints */
const DRAWN_PAINTS = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "opacity",
  "stop-color",
  "stop-opacity",
];

/** @hime5 plover.plover-act.replay.cast.grown */
const GROWN: Readonly<Record<string, string>> = {
  "act-before": "::before",
  "act-after": "::after",
};

const ownLabel = (element: Element): string =>
  pipe(
    Str.split(" ")(element.getAttribute("class") ?? ""),
    Arr.head,
    Option.filter(Str.isNonEmpty),
    Option.getOrElse(() => element.localName),
  );

/** @internal */
export const labelOf = (element: Element): string =>
  pipe(
    Rec.get(GROWN, element.localName),
    Option.flatMap((pseudo) =>
      pipe(
        Option.fromNullOr(element.parentElement),
        Option.map((parent) => `${ownLabel(parent)}${pseudo}`),
      ),
    ),
    Option.getOrElse(() => ownLabel(element)),
  );

const isWords = (node: Node): node is Text => node instanceof Text && Str.trim(node.data) !== "";

const nthWords = (element: Element, order: number): Option.Option<Text> =>
  pipe([...element.childNodes], Arr.filter(isWords), Arr.get(order));

const rangeOver = ({ ownerDocument }: Element, node: Option.Option<Node>): Range => {
  const range = ownerDocument.createRange();
  if (Option.isSome(node)) {
    range.selectNodeContents(node.value);
  }
  return range;
};

const leafWords = (element: Element): Words => ({
  text: () => element.textContent,
  range: () => rangeOver(element, Option.some(element)),
});

const mixedWords = (element: Element, order: number): Words => ({
  text: () =>
    pipe(
      nthWords(element, order),
      Option.map(({ data }) => data),
      Option.getOrElse(() => ""),
    ),
  range: () => rangeOver(element, nthWords(element, order)),
});

const isLeaf = (element: Element): boolean => element.childElementCount === NO_ENTRIES;

const leafTextOf = (element: Element): string => {
  if (isLeaf(element)) {
    return element.textContent;
  }
  return "";
};

const kindOf = (element: Element): Actor["kind"] => {
  if (element instanceof HTMLImageElement) {
    return "image";
  }
  if (element.namespaceURI === SVG_NAMESPACE) {
    return "drawing";
  }
  return "box";
};

const childrenOf = (element: Element, own: number, below: Below): readonly Actor[] => {
  const actors: Actor[] = [];
  let order = 0;
  for (const child of element.childNodes) {
    if (child instanceof Element) {
      actors.push(...below(child, own, own + PLACE_STEP + actors.length));
    }
    if (isWords(child)) {
      const words = mixedWords(element, order);
      actors.push({
        kind: "text",
        element,
        parent: own,
        words: Option.some(words),
        wording: words.text,
      });
      order += PLACE_STEP;
    }
  }
  return actors;
};

/** @hime5 plover.plover-act.replay.cast.below */
type Below = (element: Element, parent: number, own: number) => readonly Actor[];

const actorsUnder: Below = (element, parent, own) => {
  const kind = kindOf(element);
  const wording = (): string => leafTextOf(element);
  const self: Actor = { kind, element, parent, words: Option.none(), wording };
  if (kind !== "box") {
    return [self];
  }
  if (isLeaf(element)) {
    const words = Option.some(leafWords(element));
    return [self, { kind: "text", element, parent: own, words, wording }];
  }
  return [self, ...childrenOf(element, own, actorsUnder)];
};

/** @internal */
export const castOf = (stage: Element): readonly Actor[] => {
  const actors: Actor[] = [];
  for (const child of stage.children) {
    actors.push(...actorsUnder(child, TOP, actors.length));
  }
  return actors;
};

/** @internal */
export const castProblems = (stage: Element): readonly Problem[] => [
  ...pipe(
    [...stage.querySelectorAll(OPAQUE)],
    Arr.map((element) => ({
      part: labelOf(element),
      what: `The inside of ${element.localName} cannot be read. Build the picture from elements moved by CSS or JavaScript`,
    })),
  ),
  ...pipe(
    [...stage.querySelectorAll(OPERATED)],
    Arr.map((element) => ({
      part: labelOf(element),
      what: `${element.localName} is a control, and an act is only a picture. Put it outside the Act`,
    })),
  ),
];

/** @internal */
export const attributesOf = (element: Element): Readonly<Record<string, string>> =>
  pipe(
    [...element.attributes],
    Arr.filter(({ name }) => !LOOK_ATTRIBUTES.has(name) && !Str.startsWith(LENT)(name)),
    Arr.map(({ name, value }) => [name, value] as const),
    Rec.fromEntries,
  );

const paintsOf = (element: Element, paint: PaintReader): Readonly<Record<string, string>> => {
  const style = getComputedStyle(element);
  return pipe(
    DRAWN_PAINTS,
    Arr.map((name) => [name, paint.color(style.getPropertyValue(name))] as const),
    Rec.fromEntries,
  );
};

const drawnTag = (element: Element): string => {
  if (element.localName === "text") {
    return "svgText";
  }
  return element.localName;
};

/** @internal */
export const drawingOf = (element: Element, paint: PaintReader): ActNode => {
  const attrs = { ...attributesOf(element), ...paintsOf(element, paint) };
  if (isLeaf(element)) {
    return { tag: drawnTag(element), attrs, text: Str.trim(element.textContent) };
  }
  return {
    tag: drawnTag(element),
    attrs,
    children: pipe(
      [...element.children],
      Arr.map((child) => drawingOf(child, paint)),
    ),
  };
};
