import { Array as Arr, HashSet, Option, Predicate, Schema, String as Str, pipe } from "effect";

import { PLACE_STEP, SINGLE_UNIT } from "#/numbers.ts";
import type { HowMany } from "#/pick-many/index.ts";

/**
 * @hime5 dorvelin.tree.item-interface
 * @stability experimental
 */
export interface TreeItem {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean | undefined;
  readonly children?: readonly TreeItem[] | undefined;
  readonly lazy?: boolean | undefined;
}

/** @hime5 dorvelin.tree.tree-node */
const TreeItemSchema = Schema.declare(
  (value: unknown): value is TreeItem =>
    Predicate.hasProperty(value, "value") &&
    Predicate.isString(value.value) &&
    Predicate.hasProperty(value, "label") &&
    Predicate.isString(value.label),
);

/**
 * @hime5 dorvelin.tree.tree-nodes
 * @internal
 */
export const TreeItems = Schema.Array(TreeItemSchema);

/**
 * @hime5 dorvelin.tree.row
 * @stability experimental
 */
export interface TreeRow {
  readonly value: string;
  readonly label: string;
  readonly disabled: boolean;
  readonly level: number;
  readonly position: number;
  readonly count: number;
  readonly parent: string | null;
  readonly branch: boolean;
  readonly open: boolean;
  readonly check: HowMany;
}

const childrenOf = ({ children = [] }: TreeItem): readonly TreeItem[] => children;

/** @internal */
export const isBranch = (item: TreeItem): boolean =>
  item.lazy === true || Arr.isReadonlyArrayNonEmpty(childrenOf(item));

/** @internal */
export const isLeaf = (item: TreeItem): boolean => Arr.isReadonlyArrayEmpty(childrenOf(item));

/** @internal */
export const isUnloaded = (item: TreeItem): boolean =>
  item.lazy === true && Predicate.isUndefined(item.children);

const leavesOf = (item: TreeItem): readonly string[] => {
  if (item.disabled === true) {
    return [];
  }
  if (isLeaf(item)) {
    return [item.value];
  }
  return pipe(childrenOf(item), Arr.flatMap(leavesOf));
};

/** @hime5 dorvelin.tree.held */
interface Held {
  readonly expanded: HashSet.HashSet<string>;
  readonly checked: HashSet.HashSet<string>;
}

const checkOf = (item: TreeItem, checked: Held["checked"]): HowMany => {
  const leaves = leavesOf(item);
  const held = pipe(
    leaves,
    Arr.filter((leaf) => HashSet.has(checked, leaf)),
  );
  if (Arr.isReadonlyArrayEmpty(held)) {
    return "none";
  }
  if (Arr.length(held) === Arr.length(leaves)) {
    return "all";
  }
  return "some";
};

const rowsUnder = (
  items: readonly TreeItem[],
  held: Held,
  { parent, level }: Pick<TreeRow, "parent" | "level">,
): readonly TreeRow[] =>
  pipe(
    items,
    Arr.flatMap((item, index) => {
      const { value, label, disabled = false } = item;
      const branch = isBranch(item);
      const open = branch && HashSet.has(held.expanded, value);
      const row: TreeRow = {
        value,
        label,
        disabled,
        level,
        parent,
        branch,
        open,
        position: index + PLACE_STEP,
        count: Arr.length(items),
        check: checkOf(item, held.checked),
      };
      if (!open) {
        return [row];
      }
      return [
        row,
        ...rowsUnder(childrenOf(item), held, { parent: value, level: level + PLACE_STEP }),
      ];
    }),
  );

/** @internal */
export const rowsOf = (
  items: readonly TreeItem[],
  expanded: readonly string[],
  checked: readonly string[],
): readonly TreeRow[] =>
  rowsUnder(
    items,
    { expanded: HashSet.fromIterable(expanded), checked: HashSet.fromIterable(checked) },
    { parent: Option.getOrNull(Option.none<string>()), level: SINGLE_UNIT },
  );

/** @internal */
export const everyItem = (items: readonly TreeItem[]): readonly TreeItem[] =>
  pipe(
    items,
    Arr.flatMap((item) => [item, ...everyItem(childrenOf(item))]),
  );

/** @internal */
export const itemNamed = (items: readonly TreeItem[], value: string): Option.Option<TreeItem> =>
  pipe(
    everyItem(items),
    Arr.findFirst((item) => item.value === value),
  );

/** @internal */
export const checkedWith = (
  items: readonly TreeItem[],
  checked: readonly string[],
  value: string,
): Option.Option<readonly string[]> =>
  pipe(
    itemNamed(items, value),
    Option.filter(({ disabled }) => disabled !== true),
    Option.map((item) => {
      const leaves = leavesOf(item);
      if (checkOf(item, HashSet.fromIterable(checked)) === "all") {
        return pipe(checked, Arr.difference(leaves));
      }
      return pipe(checked, Arr.union(leaves));
    }),
  );

/** @hime5 dorvelin.tree.path-parts */
interface PathParts {
  readonly first: string;
  readonly rest: readonly string[];
}

const underPaths = (paths: readonly (readonly string[])[], parent: string): readonly TreeItem[] => {
  const parts = pipe(
    paths,
    Arr.flatMap(([first, ...rest]): readonly PathParts[] => {
      if (Predicate.isUndefined(first)) {
        return [];
      }
      return [{ first, rest }];
    }),
  );
  return pipe(
    parts,
    Arr.map(({ first }) => first),
    Arr.dedupe,
    Arr.map((label): TreeItem => {
      const value = `${parent}${label}`;
      const deeper = pipe(
        parts,
        Arr.filter(({ first, rest }) => first === label && Arr.isReadonlyArrayNonEmpty(rest)),
        Arr.map(({ rest }) => rest),
      );
      if (Arr.isReadonlyArrayEmpty(deeper)) {
        return { value, label };
      }
      return { value, label, children: underPaths(deeper, `${value}/`) };
    }),
  );
};

/** @stability experimental */
export const treeFromPaths = (paths: readonly string[]): readonly TreeItem[] =>
  underPaths(
    pipe(
      paths,
      Arr.map((path) => pipe(path, Str.split("/"), Arr.filter(Str.isNonEmpty))),
    ),
    "",
  );
