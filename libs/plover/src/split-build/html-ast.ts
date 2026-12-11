import { Array as Arr, Option } from "effect";
import { defaultTreeAdapter, parse, serializeOuter } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";

/** @internal */
export const elementsOf = (html: string): readonly DefaultTreeAdapterTypes.Element[] => {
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
