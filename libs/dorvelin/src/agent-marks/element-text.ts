import { Array as Arr, String as Str, pipe } from "effect";

import { isUnspoken } from "./marks.ts";

/** @hime5 dorvelin.operate-screen.spaces */
const SPACES = /\s+/gu;

/** @internal */
export const squeezed = (text: string): string => Str.trim(Str.replaceAll(text, SPACES, " "));

/** @internal */
export const partsOfText = (node: Node): readonly string[] => {
  if (node instanceof Element && isUnspoken(node)) {
    return [];
  }
  if (node instanceof Text) {
    return [node.data];
  }
  return pipe(Arr.fromIterable(node.childNodes), Arr.flatMap(partsOfText));
};

/** @internal */
export const textOf = (element: Element): string => squeezed(Arr.join(partsOfText(element), " "));
