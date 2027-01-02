import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Layer, Option, pipe } from "effect";
import { expect } from "vite-plus/test";

import { checkedWith, everyItem, isUnloaded, rowsOf, treeFromPaths } from "./rows.ts";

/** @hime5 dorvelin.tree.test.source-tree */
const SOURCE_TREE = treeFromPaths(["src/index.ts", "src/tree/rows.ts", "README.md"]);

layer(Layer.empty)("tree rows", (it) => {
  it.effect("builds a tree from paths and shows only open branches", () =>
    Effect.sync(() => {
      const values = pipe(
        everyItem(SOURCE_TREE),
        Arr.map(({ value }) => value),
      );
      const rows = pipe(
        rowsOf(SOURCE_TREE, ["src"], []),
        Arr.map(({ value, level, position, count }) => ({ value, level, position, count })),
      );

      expect(values).toStrictEqual([
        "src",
        "src/index.ts",
        "src/tree",
        "src/tree/rows.ts",
        "README.md",
      ]);
      expect(rows).toStrictEqual([
        { value: "src", level: 1, position: 1, count: 2 },
        { value: "src/index.ts", level: 2, position: 1, count: 2 },
        { value: "src/tree", level: 2, position: 2, count: 2 },
        { value: "README.md", level: 1, position: 2, count: 2 },
      ]);
    }),
  );

  it.effect("checks every leaf of a branch and marks the parents", () =>
    Effect.sync(() => {
      const checked = checkedWith(SOURCE_TREE, ["src/index.ts"], "src/tree");
      const all = pipe(
        checked,
        Option.getOrElse((): readonly string[] => []),
      );
      const marks = pipe(
        rowsOf(SOURCE_TREE, [], ["src/index.ts"]),
        Arr.map(({ check }) => check),
      );

      expect(all).toStrictEqual(["src/index.ts", "src/tree/rows.ts"]);
      expect(marks).toStrictEqual(["some", "none"]);
      expect(checkedWith(SOURCE_TREE, all, "src")).toStrictEqual(Option.some([]));
    }),
  );
});

layer(Layer.empty)("closed tree rows", (it) => {
  it.effect("leaves disabled items and tells what is not loaded", () =>
    Effect.sync(() => {
      const items = [
        { value: "far", label: "far", lazy: true },
        { value: "shut", label: "shut", disabled: true },
      ];

      expect(checkedWith(items, [], "shut")).toStrictEqual(Option.none());
      expect(pipe(items, Arr.map(isUnloaded))).toStrictEqual([true, false]);
    }),
  );
});
