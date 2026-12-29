import {
  Listbox,
  Tree,
  listboxEvents,
  treeEvents,
  treeFromPaths,
  valuesIn,
} from "@r_masseater/dorvelin";
import { movedInTree } from "@r_masseater/dorvelin/behaviors";
import { Array as Arr, Boolean as Bool, pipe } from "effect";

import { scene } from "#/scene.ts";

/** @hime5 dorvelin-gallery.colors */
const COLORS = [
  { value: "red", label: "Red" },
  { value: "green", label: "Green" },
  { value: "blue", label: "Blue", disabled: true },
  { value: "cyan", label: "Cyan" },
  { value: "gray", label: "Gray" },
] as const;

/** @hime5 dorvelin-gallery.many */
const listbox = scene({
  init: { value: valuesIn("red") },
  view: (html, { value }, set) =>
    Listbox(html, {
      props: { items: COLORS, value, multiple: true, label: "Colours", max: 3 },
      onEmit: (event) =>
        listboxEvents().match(event, {
          Picked: (picked) => set({ value: valuesIn(picked.value) }),
        }),
      view: ({ root, option, items }) => {
        const options = pipe(
          items,
          Arr.map((item) => option(html.div.children(item.label), item.value)),
        );
        return root(html.div.children(...options));
      },
    }),
});

/** @hime5 dorvelin-gallery.paths */
const PATHS = ["src/index.ts", "src/tree/rows.ts", "src/tree/state.ts", "README.md"];

const lazily = (
  items: readonly ReturnType<typeof treeFromPaths>[number][],
  loaded: boolean,
): readonly ReturnType<typeof treeFromPaths>[number][] => [
  ...items,
  Bool.match(loaded, {
    onFalse: (): ReturnType<typeof treeFromPaths>[number] => ({
      value: "far",
      label: "far",
      lazy: true,
    }),
    onTrue: (): ReturnType<typeof treeFromPaths>[number] => ({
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

/** @hime5 dorvelin-gallery.tree-state */
interface TreeState {
  readonly items: readonly ReturnType<typeof treeFromPaths>[number][];
  readonly expanded: readonly string[];
  readonly checked: readonly string[];
  readonly picked: string;
  readonly locked: boolean;
}

/** @hime5 dorvelin-gallery.tree-init */
const TREE: TreeState = {
  items: lazily(treeFromPaths(PATHS), false),
  expanded: ["src"],
  checked: ["src/index.ts"],
  picked: "nothing",
  locked: false,
};

/** @hime5 dorvelin-gallery.locked-tree */
const LOCKED_TREE: TreeState = {
  ...TREE,
  items: [
    { value: "draft", label: "Draft" },
    { value: "sealed", label: "Sealed", disabled: true },
    {
      value: "archive",
      label: "Archive",
      disabled: true,
      children: [{ value: "old", label: "Old" }],
    },
  ],
  expanded: ["archive"],
  checked: ["sealed", "old"],
};

const treeOf = (init: TreeState): ReturnType<typeof scene> =>
  scene({
    init,
    view: (html, { picked, locked, ...state }, set) =>
      Tree(html, {
        props: { ...state, label: "Files", movable: true, disabled: locked },
        onEmit: (event) =>
          treeEvents().match(event, {
            Toggled: ({ value, open }) => set({ expanded: branched(state.expanded, value, open) }),
            RequestedChildren: () => set({ items: lazily(treeFromPaths(PATHS), true) }),
            Picked: ({ value }) => set({ picked: String(value) }),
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
          const lock = html.button.on("click", set({ locked: true })).children("Lock");
          return html.div.children(
            root(html.div.children(...drawn)),
            html.output.children(picked),
            lock,
          );
        },
      }),
  });

/** @hime5 dorvelin-gallery.lists */
export const LISTS = {
  listbox,
  tree: treeOf(TREE),
  lockedTree: treeOf(LOCKED_TREE),
} as const;
