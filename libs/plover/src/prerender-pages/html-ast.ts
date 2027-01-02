import { attributeOf } from "@r_masseater/quinvaro";
import { Array as Arr, MutableHashMap, Option, pipe } from "effect";
import { defaultTreeAdapter, parse, serializeOuter } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";

/** @hime5 plover.html-ast.parsed-kept */
const PARSED_KEPT = 64;

/** @hime5 plover.html-ast.none-spare */
const NONE_SPARE = 0;

/** @hime5 plover.html-ast.parsed */
const parsed = MutableHashMap.empty<string, readonly DefaultTreeAdapterTypes.Element[]>();

/** @internal */
export const elementsIn = (
  root: DefaultTreeAdapterTypes.Node,
): readonly DefaultTreeAdapterTypes.Element[] => {
  const elements: DefaultTreeAdapterTypes.Element[] = [];
  const visit = (node: DefaultTreeAdapterTypes.Node): void => {
    if (defaultTreeAdapter.isElementNode(node)) {
      elements.push(node);
    }
    if ("childNodes" in node) {
      for (const child of node.childNodes) {
        visit(child);
      }
    }
  };
  visit(root);
  return elements;
};

const kept = (
  html: string,
  elements: readonly DefaultTreeAdapterTypes.Element[],
): readonly DefaultTreeAdapterTypes.Element[] => {
  MutableHashMap.set(parsed, html, elements);
  const spare = Math.max(MutableHashMap.size(parsed) - PARSED_KEPT, NONE_SPARE);
  for (const oldest of pipe(parsed, MutableHashMap.keys, Arr.fromIterable, Arr.take(spare))) {
    MutableHashMap.remove(parsed, oldest);
  }
  return elements;
};

/** @internal */
export const elementsOf = (html: string): readonly DefaultTreeAdapterTypes.Element[] =>
  pipe(
    MutableHashMap.get(parsed, html),
    Option.getOrElse(() => kept(html, elementsIn(parse(html)))),
  );

/** @internal */
export const hasAttribute = (element: DefaultTreeAdapterTypes.Element, name: string): boolean =>
  Option.isSome(attributeOf(name)(element));

/** @internal */
export const outerHtmlOf = (element: DefaultTreeAdapterTypes.Element): string =>
  serializeOuter(element);

/** @hime5 plover.html-ast.unread */
const UNREAD: ReadonlySet<string> = new Set(["script", "style", "noscript", "template", "head"]);

const isKept = (node: DefaultTreeAdapterTypes.Element): boolean =>
  !UNREAD.has(node.tagName) && !Option.contains(attributeOf("translate")(node), "no");

/** @internal */
export const shownTextsOf = (html: string): readonly string[] => {
  const texts: string[] = [];
  const collect = (node: DefaultTreeAdapterTypes.Node): void => {
    if (defaultTreeAdapter.isTextNode(node)) {
      texts.push(defaultTreeAdapter.getTextNodeContent(node));
      return;
    }
    if (defaultTreeAdapter.isElementNode(node) && !isKept(node)) {
      return;
    }
    if ("childNodes" in node) {
      for (const child of node.childNodes) {
        collect(child);
      }
    }
  };
  collect(parse(html));
  return texts;
};
