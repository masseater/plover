import { Array as Arr, Option } from "effect";
import { defaultTreeAdapter, parse, serializeOuter } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";

/** @hime5 plover.html-ast.parsed-kept */
const PARSED_KEPT = 64;

/** @hime5 plover.html-ast.parsed */
const parsed = new Map<string, readonly DefaultTreeAdapterTypes.Element[]>();

const parsedElements = (html: string): readonly DefaultTreeAdapterTypes.Element[] => {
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
  visit(parse(html));
  return elements;
};

const kept = (
  html: string,
  elements: readonly DefaultTreeAdapterTypes.Element[],
): readonly DefaultTreeAdapterTypes.Element[] => {
  parsed.set(html, elements);
  for (const oldest of parsed.keys()) {
    if (parsed.size <= PARSED_KEPT) {
      break;
    }
    parsed.delete(oldest);
  }
  return elements;
};

/** @internal */
export const elementsOf = (html: string): readonly DefaultTreeAdapterTypes.Element[] =>
  parsed.get(html) ?? kept(html, parsedElements(html));

/** @internal */
export const attributeOf = (
  element: DefaultTreeAdapterTypes.Element,
  name: string,
): Option.Option<string> => {
  for (const attr of element.attrs) {
    if (attr.name === name) {
      return Option.some(attr.value);
    }
  }
  return Option.none();
};

/** @internal */
export const hasAttribute = (element: DefaultTreeAdapterTypes.Element, name: string): boolean =>
  Option.isSome(attributeOf(element, name));

/** @internal */
export const textContentOf = (element: DefaultTreeAdapterTypes.Element): string => {
  const chunks: string[] = [];
  const collect = (node: DefaultTreeAdapterTypes.Node): void => {
    if (defaultTreeAdapter.isTextNode(node)) {
      chunks.push(defaultTreeAdapter.getTextNodeContent(node));
      return;
    }
    if ("childNodes" in node) {
      for (const child of node.childNodes) {
        collect(child);
      }
    }
  };
  collect(element);
  return Arr.join(chunks, "");
};

/** @internal */
export const outerHtmlOf = (element: DefaultTreeAdapterTypes.Element): string =>
  serializeOuter(element);

/** @hime5 plover.html-ast.unread */
const UNREAD: ReadonlySet<string> = new Set(["script", "style", "noscript", "template", "head"]);

const isKept = (node: DefaultTreeAdapterTypes.Element): boolean =>
  !UNREAD.has(node.tagName) && !Option.contains(attributeOf(node, "translate"), "no");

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
