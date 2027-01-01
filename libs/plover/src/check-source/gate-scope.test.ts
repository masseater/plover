import { Array as Arr, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { checksWithin } from "./gate-scope.ts";
import type { Scope } from "./gate-scope.ts";

/** @hime5 plover.gate-scope.test.names */
const NAMES: readonly string[] = [
  "page.ts",
  "page.tsx",
  "todos.server.ts",
  "todos.server.tsx",
  "page.test.ts",
  "page.test.tsx",
  "generated/routes.ts",
];

const checked = (scope: Scope): readonly string[] =>
  pipe(
    NAMES,
    Arr.filter((name) => checksWithin([])(scope, "/app", `/app/src/${name}`)),
  );

test("a rule for browser code reads neither server files nor tests, in .ts and in .tsx", () => {
  expect(checked({ reach: "app" })).toStrictEqual(["page.ts", "page.tsx"]);
});

test("a rule for server code reads server files too", () => {
  expect(checked({ reach: "app", servers: true })).toStrictEqual([
    "page.ts",
    "page.tsx",
    "todos.server.ts",
    "todos.server.tsx",
  ]);
});
