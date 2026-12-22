import { Array as Arr, Option, Predicate, pipe } from "effect";

/** @hime5 dorvelin.listbox-extras.pick-many-item */
interface Item {
  readonly value: string;
  readonly label?: string | undefined;
  readonly disabled?: boolean | undefined;
}

/**
 * @hime5 dorvelin.listbox-extras.pick-many-all
 * @stability experimental
 */
export const SELECT_ALL = "dorvelin:all";

/** @internal */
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

/** @hime5 dorvelin.listbox-extras.pick-many-pool */
interface Pool {
  readonly items: readonly Item[];
  readonly chosen: readonly string[];
  readonly limit?: number | undefined;
}

/** @internal */
export const allState = ({ items, chosen, limit }: Pool): "all" | "some" | "none" => {
  const enabled = enabledIn(items);
  const held = pipe(chosen, Arr.intersection(enabled));
  if (Arr.isReadonlyArrayEmpty(held)) {
    return "none";
  }
  if (Arr.length(held) === Arr.length(limited(enabled, limit))) {
    return "all";
  }
  return "some";
};

/** @internal */
export const pickedFrom = (pool: Pool, picked: readonly string[]): readonly string[] => {
  const enabled = enabledIn(pool.items);
  if (!Arr.contains(picked, SELECT_ALL)) {
    return limited(picked, pool.limit);
  }
  if (allState(pool) === "all") {
    return pipe(pool.chosen, Arr.difference(enabled));
  }
  return limited(pipe(pool.chosen, Arr.union(enabled)), pool.limit);
};

/** @internal */
export const isFull = ({ chosen, limit }: Omit<Pool, "items">): boolean =>
  Predicate.isNotUndefined(limit) && Arr.length(chosen) >= limit;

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
      if (Arr.contains(pool.chosen, item.value)) {
        return item;
      }
      return closed(item);
    }),
  );
};
