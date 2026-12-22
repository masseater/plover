import {
  Array as Arr,
  Effect,
  HashSet,
  Number as Num,
  Predicate,
  String as Str,
  pipe,
} from "effect";
import { defaultTreeAdapter, parse } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";
import { Visitor } from "vite/rolldown/utils";

import { parseSource } from "./parse-source.ts";

/** @hime5 plover.known-text.first-shown */
const FIRST_SHOWN = 0x20;

/** @hime5 plover.known-text.first-surrogate */
const FIRST_SURROGATE = 0xd8_00;

/** @hime5 plover.known-text.last-surrogate */
const LAST_SURROGATE = 0xdf_ff;

const isSurrogate = Num.between({ minimum: FIRST_SURROGATE, maximum: LAST_SURROGATE });

const isShown = (character: number): boolean => character >= FIRST_SHOWN && !isSurrogate(character);

/** @internal */
export const textsInHtml = (html: string): readonly string[] => {
  const texts: string[] = [];
  const collect = (node: DefaultTreeAdapterTypes.Node): void => {
    if (defaultTreeAdapter.isTextNode(node)) {
      texts.push(node.value);
    }
    if (defaultTreeAdapter.isElementNode(node)) {
      for (const { value } of node.attrs) {
        texts.push(value);
      }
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

/** @internal */
export const textsInScript = (code: string): Effect.Effect<readonly string[]> =>
  parseSource("asset.js", code).pipe(
    Effect.map(({ program }) => {
      const texts: string[] = [];
      new Visitor({
        Literal: ({ value }): void => {
          if (Predicate.isString(value)) {
            texts.push(value);
          }
        },
        TemplateElement: ({ value }): void => {
          texts.push(value.cooked ?? value.raw);
        },
      }).visit(program);
      return texts;
    }),
  );

/** @hime5 plover.known-text.first */
const FIRST = 0;

const codeOf = Str.codePointAt(FIRST);

/** @internal */
export const charactersOf = (texts: readonly string[]): HashSet.HashSet<number> => {
  const written = Arr.join(texts, "");
  const found = new Set(`${written}${Str.toUpperCase(written)}`);
  return HashSet.fromIterable(
    pipe(Arr.fromIterable(found), Arr.map(codeOf), Arr.getSomes, Arr.filter(isShown)),
  );
};
