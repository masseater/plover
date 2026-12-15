import { Array as Arr, Effect, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { typesModule } from "./codegen.ts";

test("the generated types file groups imports as packages, then # aliases, then relative paths", () =>
  Effect.gen(function* grouped() {
    const code = yield* typesModule({
      services: [
        { id: "#/entities/todo/index.ts", name: "ListTodos", source: "#/entities/todo/index.ts" },
        { id: "@acme/todo", name: "AddTodo", source: "@acme/todo" },
      ],
      layers: [{ file: "./todos.server.ts", name: "ListTodosLive" }],
      register: "@masseater.dev/plover/register",
      entry: true,
      app: false,
    });

    expect(code).toBe(
      pipe(
        [
          'import type { AddTodo as service1 } from "@acme/todo";',
          "",
          'import type { ListTodos as service0 } from "#/entities/todo/index.ts";',
          "",
          'import type { ListTodosLive as server0 } from "./todos.server.ts";',
          "",
          "/** @stability experimental */",
          'export type { Register } from "@masseater.dev/plover/register";',
          "",
          'declare module "@masseater.dev/plover/register" {',
          "  interface Register {",
          "    readonly remote: typeof service0 | typeof service1;",
          "    readonly server: typeof server0;",
          "  }",
          "}",
          "",
        ],
        Arr.join("\n"),
      ),
    );
  }).pipe(Effect.runPromise));

test("an app registers the type of its theme so the parts take only its tones and series", () =>
  Effect.gen(function* themed() {
    const code = yield* typesModule({
      services: [],
      layers: [],
      register: "@masseater.dev/plover/register",
      entry: true,
      app: true,
    });

    expect(code).toContain('import type { theme } from "#/theme.ts";');
    expect(code).toContain("    readonly theme: typeof theme;");
  }).pipe(Effect.runPromise));
