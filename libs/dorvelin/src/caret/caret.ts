import { Effect, Array as Arr, Option, Predicate, String as Str, pipe } from "effect";

import type { AnyBox } from "#/box.ts";
import { KEY } from "#/keys.ts";
import { NO_AMOUNT, NO_ENTRIES, START_INDEX } from "#/numbers.ts";

/**
 * @hime5 dorvelin.caret.token-mark
 * @internal
 */
export const TOKEN_MARK = "\u{FFFC}";

/** @hime5 dorvelin.caret.field */
type Field = HTMLInputElement | HTMLTextAreaElement;

/**
 * @hime5 dorvelin.caret.caret
 * @internal
 */
export interface Caret {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

const isField = (node: HTMLElement): node is Field =>
  node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement;

const isToken = (node: Node): boolean =>
  node instanceof HTMLElement && node.matches("[data-token]");

const isLastBreak = (node: Node): boolean =>
  node instanceof HTMLBRElement && Predicate.isNull(node.nextSibling);

const flatOf = (node: Node): string => {
  if (isToken(node)) {
    return TOKEN_MARK;
  }
  if (node instanceof HTMLBRElement) {
    return Str.repeat(Number(!isLastBreak(node)))("\n");
  }
  if (node instanceof Text) {
    return node.data;
  }
  return pipe(Arr.fromIterable(node.childNodes), Arr.map(flatOf), Arr.join(""));
};

const flatOffset = (root: HTMLElement, node: Node, offset: number): number => {
  const range = root.ownerDocument.createRange();
  range.setStart(root, START_INDEX);
  range.setEnd(node, offset);
  return Str.length(flatOf(range.cloneContents()));
};

/** @internal */
export const readCaret = (field: HTMLElement): Option.Option<Caret> => {
  if (isField(field)) {
    const { value: text, selectionStart, selectionEnd } = field;
    return Option.some({
      text,
      start: selectionStart ?? NO_AMOUNT,
      end: selectionEnd ?? NO_AMOUNT,
    });
  }
  return pipe(
    Option.fromNullOr(field.ownerDocument.getSelection()),
    Option.filter(({ anchorNode }) => field.contains(anchorNode)),
    Option.filter(({ rangeCount }) => rangeCount > NO_ENTRIES),
    Option.map((selection) => selection.getRangeAt(START_INDEX)),
    Option.map(({ startContainer, startOffset, endContainer, endOffset }) => ({
      text: flatOf(field),
      start: flatOffset(field, startContainer, startOffset),
      end: flatOffset(field, endContainer, endOffset),
    })),
  );
};

/** @hime5 dorvelin.caret.place */
interface Place {
  readonly node: Node;
  readonly offset: number;
}

const placeIn = (root: Node, at: number): Place => {
  const state = { left: at };
  for (const child of root.childNodes) {
    const size = Str.length(flatOf(child));
    if (child instanceof Text && state.left <= size) {
      return { node: child, offset: state.left };
    }
    if (state.left < size) {
      return { node: root, offset: Arr.fromIterable(root.childNodes).indexOf(child) };
    }
    state.left -= size;
  }
  return { node: root, offset: root.childNodes.length };
};

/** @internal */
export const putCaret = (field: HTMLElement, at: number): Effect.Effect<void> =>
  Effect.sync(() => {
    if (isField(field)) {
      field.setSelectionRange(at, at);
      return;
    }
    const { node, offset } = placeIn(field, at);
    const selection = Option.fromNullOr(field.ownerDocument.getSelection());
    if (Option.isSome(selection)) {
      selection.value.collapse(node, offset);
    }
  });

/** @hime5 dorvelin.caret.mirrored */
const MIRRORED = [
  "box-sizing",
  "border-left-width",
  "border-right-width",
  "border-top-width",
  "border-bottom-width",
  "padding-left",
  "padding-right",
  "padding-top",
  "padding-bottom",
  "font",
  "letter-spacing",
  "line-height",
  "text-align",
  "text-indent",
  "text-transform",
  "word-spacing",
  "tab-size",
  "direction",
];

/** @hime5 dorvelin.caret.hidden */
const HIDDEN = {
  position: "fixed",
  visibility: "hidden",
  overflowWrap: "break-word",
  whiteSpace: "pre",
};

const mirrorOf = (field: Field): HTMLElement => {
  const mirror = field.ownerDocument.createElement("div");
  const style = getComputedStyle(field);
  for (const name of MIRRORED) {
    mirror.style.setProperty(name, style.getPropertyValue(name));
  }
  Object.assign(mirror.style, HIDDEN, { width: `${field.offsetWidth}px` });
  if (field instanceof HTMLTextAreaElement) {
    mirror.style.setProperty("white-space", "pre-wrap");
  }
  return mirror;
};

const measured = (field: Field, at: number): { readonly from: DOMRect; readonly mark: DOMRect } => {
  const mirror = mirrorOf(field);
  const mark = field.ownerDocument.createElement("span");
  mark.textContent = pipe(`${field.value} `, Str.slice(at));
  mirror.append(pipe(field.value, Str.slice(START_INDEX, at)), mark);
  field.ownerDocument.body.append(mirror);
  const [first = mark.getBoundingClientRect()] = mark.getClientRects();
  const from = mirror.getBoundingClientRect();
  mirror.remove();
  return { from, mark: first };
};

const fieldRect = (field: Field, at: number): AnyBox => {
  const { from, mark } = measured(field, at);
  const box = field.getBoundingClientRect();
  return {
    x: box.x + mark.x - from.x - field.scrollLeft,
    y: box.y + mark.y - from.y - field.scrollTop,
    width: NO_AMOUNT,
    height: mark.height,
  };
};

/** @internal */
export const caretRect = (field: HTMLElement, at: number): AnyBox => {
  if (isField(field)) {
    return fieldRect(field, at);
  }
  const range = field.ownerDocument.createRange();
  const { node, offset } = placeIn(field, at);
  range.setStart(node, offset);
  const rects = Arr.fromIterable(range.getClientRects());
  const { x, y, height } = pipe(
    Arr.last(rects),
    Option.getOrElse(() => field.getBoundingClientRect()),
  );
  return { x, y, width: NO_AMOUNT, height };
};

/** @internal */
export const isOnEdge = ({ text, start, end }: Caret, key: string): boolean => {
  if (start !== end) {
    return false;
  }
  if (key === KEY.ArrowUp) {
    return !pipe(text, Str.slice(START_INDEX, start), Str.includes("\n"));
  }
  return key === KEY.ArrowDown && !pipe(text, Str.slice(end), Str.includes("\n"));
};
