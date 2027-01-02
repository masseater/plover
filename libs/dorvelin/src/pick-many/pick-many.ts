import { Array as Arr, Option, Predicate, Result, pipe } from "effect";

import { choicesIn, togglesIn } from "#/describe-choices/index.ts";
import type { AgentOption } from "#/describe-part/index.ts";
import { truth } from "#/flag.ts";

/** @stability experimental */
export type Item = Omit<AgentOption, "group">;

/**
 * @hime5 dorvelin.pick-many.all
 * @stability experimental
 */
export const SELECT_ALL = "dorvelin:all";

/** @stability experimental */
export const selectAllValue = (): typeof SELECT_ALL => SELECT_ALL;

/** @stability experimental */
export const valuesIn = (
  value: string | readonly string[] | null | undefined,
): readonly string[] => {
  if (Predicate.isNullish(value)) {
    return [];
  }
  if (Predicate.isString(value)) {
    return [value];
  }
  return value;
};

const enabledIn = (items: readonly Item[]): readonly string[] =>
  pipe(
    items,
    Arr.filter(({ disabled }) => disabled !== true),
    Arr.map(({ value }) => value),
  );

const limited = (values: readonly string[], limit: number | undefined): readonly string[] =>
  Option.match(Option.fromUndefinedOr(limit), {
    onNone: () => values,
    onSome: (most) => pipe(values, Arr.take(most)),
  });

/**
 * @hime5 dorvelin.pick-many.pool
 * @stability experimental
 */
export interface Pool {
  readonly items: readonly Item[];
  readonly value?: string | readonly string[] | null | undefined;
  readonly multiple?: boolean | undefined;
  readonly max?: number | undefined;
}

/**
 * @hime5 dorvelin.pick-many.how-many
 * @internal
 */
export type HowMany = "all" | "some" | "none";

/** @internal */
export const allState = ({ items, value, max }: Pool): HowMany => {
  const enabled = enabledIn(items);
  const held = pipe(valuesIn(value), Arr.intersection(enabled));
  if (Arr.isReadonlyArrayEmpty(held)) {
    return "none";
  }
  if (Arr.length(held) === Arr.length(limited(enabled, max))) {
    return "all";
  }
  return "some";
};

/** @internal */
export const pickedFrom = (pool: Pool, picked: readonly string[]): readonly string[] => {
  const enabled = enabledIn(pool.items);
  if (!Arr.contains(picked, SELECT_ALL)) {
    return limited(picked, pool.max);
  }
  if (allState(pool) === "all") {
    return pipe(valuesIn(pool.value), Arr.difference(enabled));
  }
  return limited(pipe(valuesIn(pool.value), Arr.union(enabled)), pool.max);
};

/** @internal */
export const isFull = ({ value, max }: Omit<Pool, "items">): boolean =>
  Predicate.isNotUndefined(max) && Arr.length(valuesIn(value)) >= max;

const closed = <Listed extends Item>(item: Listed): Listed & Readonly<{ disabled: true }> => ({
  ...item,
  disabled: true,
});

/** @internal */
export const withinLimit = <Listed extends Item>(
  items: readonly Listed[],
  pool: Omit<Pool, "items">,
): readonly (Listed | (Listed & Readonly<{ disabled: true }>))[] => {
  if (!isFull(pool)) {
    return items;
  }
  return pipe(
    items,
    Arr.map((item) => {
      if (Arr.contains(valuesIn(pool.value), item.value)) {
        return item;
      }
      return closed(item);
    }),
  );
};

/** @internal */
export const selectAllItem = (
  props: Readonly<{ selectAll?: string | undefined; multiple?: boolean | undefined }>,
): readonly Readonly<{ value: string; label: string }>[] =>
  pipe(
    Option.fromUndefinedOr(props.selectAll),
    Option.filter(() => props.multiple === true),
    Option.map((label) => ({ value: SELECT_ALL, label })),
    Option.toArray,
  );

/** @internal */
export const allMarks = (
  pool: Pool,
  value: string,
): { readonly "aria-selected"?: ReturnType<typeof truth>; readonly "data-indeterminate"?: "" } => {
  const state = allState(pool);
  if (value !== SELECT_ALL || state === "none") {
    return {};
  }
  if (state === "all") {
    return { "aria-selected": truth(true) };
  }
  return { "aria-selected": truth(false), "data-indeterminate": "" };
};

const whole = (
  pool: Pool,
  picked: readonly string[],
): Option.Option<readonly string[] | string> => {
  if (pool.multiple === true) {
    return Option.some(picked);
  }
  return Arr.head(picked);
};

/** @hime5 dorvelin.pick-many.chosen */
type Chosen = Result.Result<string | readonly string[] | null, string>;

const chosenBy = (
  judged: typeof choicesIn,
  pool: Pool,
  value: string | readonly string[],
): Chosen => {
  const values = valuesIn(value);
  if (Arr.length(limited(values, pool.max)) < Arr.length(values)) {
    return Result.fail(`at most ${pool.max} values can be picked`);
  }
  return judged(pool.items, { held: valuesIn(pool.value), wanted: values }, (picked) =>
    Option.getOrNull(whole(pool, picked)),
  );
};

/** @internal */
export const chosenIn = (pool: Pool, value: string | readonly string[]): Chosen =>
  chosenBy(choicesIn, pool, value);

/** @internal */
export const clickedIn = (pool: Pool, value: string | readonly string[]): Chosen => {
  if (pool.multiple === true) {
    return chosenBy(togglesIn, pool, value);
  }
  return chosenIn(pool, value);
};
