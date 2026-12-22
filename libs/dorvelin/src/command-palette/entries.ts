import {
  Array as Arr,
  Number as Num,
  Option,
  Order,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";

import { Shortcut } from "#/shortcut/index.ts";

/**
 * @hime5 dorvelin.command-palette.item
 * @stability experimental
 */
export const CommandItem = Schema.Struct({
  value: Schema.String,
  label: Schema.String,
  group: Schema.optional(Schema.String),
  parent: Schema.optional(Schema.String),
  keywords: Schema.String.pipe(Schema.Array, Schema.optional),
  shortcut: Schema.optional(Shortcut),
  disabled: Schema.optional(Schema.Boolean),
});

/** @internal */
export type Entry = typeof CommandItem.Type;

/** @hime5 dorvelin.command-palette.scores */
const SCORES = { whole: 4, start: 3, word: 2, inside: 1, none: 0 } as const;

const wordScore = (text: string, word: string): number => {
  if (text === word) {
    return SCORES.whole;
  }
  if (pipe(text, Str.startsWith(word))) {
    return SCORES.start;
  }
  if (pipe(text, Str.includes(` ${word}`))) {
    return SCORES.word;
  }
  if (pipe(text, Str.includes(word))) {
    return SCORES.inside;
  }
  return SCORES.none;
};

const wordsOf = (query: string): readonly string[] =>
  pipe(query, Str.toLowerCase, Str.split(/\s+/u), Arr.filter(Str.isNonEmpty));

const scoreOf = ({ label, keywords = [] }: Entry, words: readonly string[]): number => {
  const texts = pipe([label, ...keywords], Arr.map(Str.toLowerCase));
  const scores = pipe(
    words,
    Arr.map((word) =>
      pipe(
        texts,
        Arr.map((text) => wordScore(text, word)),
        Num.sumAll,
      ),
    ),
  );
  if (Arr.contains(scores, SCORES.none)) {
    return SCORES.none;
  }
  return Num.sumAll(scores);
};

/** @stability experimental */
export const matchedCommands = (items: readonly Entry[], query: string): readonly Entry[] => {
  const words = wordsOf(query);
  if (Arr.isReadonlyArrayEmpty(words)) {
    return items;
  }
  const best = pipe(
    Num.Order,
    Order.mapInput((scored: { readonly score: number }) => -scored.score),
  );
  return pipe(
    items,
    Arr.map((item) => ({ item, score: scoreOf(item, words) })),
    Arr.filter(({ score }) => score !== SCORES.none),
    Arr.sortBy(best),
    Arr.map(({ item }) => item),
  );
};

/** @internal */
export const onPage = (items: readonly Entry[], path: readonly string[]): readonly Entry[] => {
  const page = pipe(Arr.last(path), Option.getOrUndefined);
  return pipe(
    items,
    Arr.filter(({ parent }) => parent === page),
  );
};

/** @internal */
export const underPage = (items: readonly Entry[], path: readonly string[]): readonly Entry[] => {
  const own = onPage(items, path);
  const nested = pipe(
    own,
    Arr.flatMap(({ value }) => underPage(items, [value])),
  );
  return [...own, ...nested];
};

/** @internal */
export const hasPage = (items: readonly Entry[], value: string): boolean =>
  pipe(
    items,
    Arr.some(({ parent }) => parent === value),
  );

/** @internal */
export const entryAt = (items: readonly Entry[], value: string): Option.Option<Entry> =>
  pipe(
    items,
    Arr.findFirst((item) => item.value === value),
  );

/** @internal */
export const pathTo = (items: readonly Entry[], value: string): readonly string[] =>
  pipe(
    entryAt(items, value),
    Option.flatMap(({ parent }) => Option.fromUndefinedOr(parent)),
    Option.match({
      onNone: () => [],
      onSome: (parent) => [...pathTo(items, parent), parent],
    }),
  );

/**
 * @hime5 dorvelin.command-palette.group
 * @stability experimental
 */
export interface CommandGroup {
  readonly label: string;
  readonly items: readonly Entry[];
}

/** @internal */
export const groupedCommands = (items: readonly Entry[]): readonly CommandGroup[] =>
  pipe(
    items,
    Arr.groupBy(({ group = "" }) => group),
    Rec.toEntries,
    Arr.map(([label, grouped]) => ({ label, items: grouped })),
  );
