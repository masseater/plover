import { Array as Arr, Boolean as Bool, pipe } from "effect";

import { movedInTree } from "#/behaviors/index.ts";
import { valuesIn } from "#/listbox-extras/index.ts";
import { Listbox, ListboxEvents } from "#/listbox/index.ts";
import { scene } from "#/stage/scene.ts";
import { Tree, TreeEvents, treeFromPaths } from "#/tree/index.ts";
import type { TreeItem } from "#/tree/index.ts";

/** @hime5 dorvelin.stage.colors */
const COLORS = [
  { value: "red", label: "Red" },
  { value: "green", label: "Green" },
  { value: "blue", label: "Blue", disabled: true },
  { value: "cyan", label: "Cyan" },
  { value: "gray", label: "Gray" },
] as const;

/** @hime5 dorvelin.stage.many */
const listbox = scene({
  init: { value: valuesIn("red") },
  view: (html, { value }, set) =>
    Listbox(html, {
      props: { items: COLORS, value, multiple: true, label: "Colours", max: 3 },
      onEmit: (event) =>
        ListboxEvents.match(event, { Picked: (picked) => set({ value: valuesIn(picked.value) }) }),
      view: ({ root, option, items }) => {
        const options = pipe(
          items,
          Arr.map((item) => option(html.div.children(item.label), item.value)),
        );
        return root(html.div.children(...options));
      },
    }),
});

/** @hime5 dorvelin.stage.paths */
const PATHS = ["src/index.ts", "src/tree/rows.ts", "src/tree/state.ts", "README.md"] as const;

const lazily = (items: readonly TreeItem[], loaded: boolean): readonly TreeItem[] => [
  ...items,
  Bool.match(loaded, {
    onFalse: (): TreeItem => ({ value: "far", label: "far", lazy: true }),
    onTrue: (): TreeItem => ({
      value: "far",
      label: "far",
      children: [{ value: "near", label: "near" }],
    }),
  }),
];

const branched = (values: readonly string[], value: string, open: boolean): readonly string[] =>
  Bool.match(open, {
    onFalse: () =>
      pipe(
        values,
        Arr.filter((held) => held !== value),
      ),
    onTrue: () => pipe(values, Arr.append(value)),
  });

const mark = (branch: boolean, open: boolean): string => {
  if (!branch) {
    return "- ";
  }
  return Bool.match(open, { onFalse: () => "> ", onTrue: () => "v " });
};

/** @hime5 dorvelin.stage.tree-state */
interface TreeState {
  readonly items: readonly TreeItem[];
  readonly expanded: readonly string[];
  readonly checked: readonly string[];
}

/** @hime5 dorvelin.stage.tree-init */
const TREE: TreeState = {
  items: lazily(treeFromPaths(PATHS), false),
  expanded: ["src"],
  checked: ["src/index.ts"],
};

/** @hime5 dorvelin.stage.tree */
const tree = scene({
  init: TREE,
  view: (html, state, set) =>
    Tree(html, {
      props: { ...state, label: "Files", movable: true },
      onEmit: (event) =>
        TreeEvents.match(event, {
          Toggled: ({ value, open }) => set({ expanded: branched(state.expanded, value, open) }),
          RequestedChildren: () => set({ items: lazily(treeFromPaths(PATHS), true) }),
          Picked: () => set({}),
          Checked: ({ checked }) => set({ checked }),
          Moved: (move) => set({ items: movedInTree(state.items, move) }),
        }),
      view: ({ root, row, toggle, check, rows }) => {
        const drawn = pipe(
          rows,
          Arr.map(({ value, label, level, branch, open, check: checked }) => {
            const twisty = toggle(html.span.children(mark(branch, open)), value);
            const box = check(html.span.children(`[${checked}] `), value);
            const indent = { paddingInlineStart: `${level}em` };
            return row(html.div.style(indent).children(twisty, box, label), value);
          }),
        );
        return root(html.div.children(...drawn));
      },
    }),
});

/** @hime5 dorvelin.stage.lists */
export const LISTS = { listbox, tree } as const;
