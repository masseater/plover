import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Layer, pipe } from "effect";
import { expect } from "vite-plus/test";

import { groupedCommands, hasPage, matchedCommands, onPage, pathTo, underPage } from "./entries.ts";
import type { Entry } from "./entries.ts";

/** @hime5 dorvelin.command-palette.test.commands */
const COMMANDS: readonly Entry[] = [
  { value: "open", label: "Open file", group: "File" },
  { value: "theme", label: "Change theme", keywords: ["colour"], group: "View" },
  { value: "dark", label: "Dark", parent: "theme" },
  { value: "reopen", label: "Reopen", group: "File" },
];

const valuesOf = (items: readonly Entry[]): readonly string[] =>
  pipe(
    items,
    Arr.map(({ value }) => value),
  );

/** @hime5 dorvelin.command-palette.test.queries */
const QUERIES = [
  { query: "open", found: ["open", "reopen"] },
  { query: "COLOUR", found: ["theme"] },
  { query: "file open", found: ["open"] },
  { query: "  ", found: ["open", "theme", "dark", "reopen"] },
  { query: "zzz", found: [] },
];

layer(Layer.empty)("command entries", (it) => {
  it.effect.each(QUERIES)("finds commands for '$query'", ({ query, found }) =>
    Effect.sync(() => {
      expect(valuesOf(matchedCommands(COMMANDS, query))).toStrictEqual(found);
    }),
  );

  it.effect("walks nested pages", () =>
    Effect.sync(() => {
      expect(valuesOf(onPage(COMMANDS, ["theme"]))).toStrictEqual(["dark"]);
      expect(valuesOf(underPage(COMMANDS, []))).toStrictEqual(["open", "theme", "reopen", "dark"]);
      expect([hasPage(COMMANDS, "theme"), hasPage(COMMANDS, "open")]).toStrictEqual([true, false]);
      expect(pathTo(COMMANDS, "dark")).toStrictEqual(["theme"]);
    }),
  );

  it.effect("groups commands", () =>
    Effect.sync(() => {
      const labels = pipe(
        groupedCommands(onPage(COMMANDS, [])),
        Arr.map(({ label, items }) => ({ label, values: valuesOf(items) })),
      );

      expect(labels).toStrictEqual([
        { label: "File", values: ["open", "reopen"] },
        { label: "View", values: ["theme"] },
      ]);
    }),
  );
});
