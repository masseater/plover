import { Array as Arr, Effect, Option, pipe } from "effect";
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
      register: "@r_masseater/plover/register",
      entry: true,
      routes: Option.none(),
    });

    expect(code).not.toContain("routes");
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
          'export type { Register } from "@r_masseater/plover/register";',
          "",
          'declare module "@r_masseater/plover/register" {',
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

test("an app registers the values of plover() and its routes, so the parts take only its tones, series and paths", () =>
  Effect.gen(function* themed() {
    const code = yield* typesModule({
      services: [],
      layers: [],
      register: "@r_masseater/plover/register",
      entry: true,
      routes: Option.some({ file: "#/routes.ts", name: "AppRoute" }),
    });

    expect(code).toContain('/// <reference path="../../node_modules/.plover/site-config.d.ts" />');
    expect(code).toContain('import type { AppRoute as routes } from "#/routes.ts";');
    expect(code).toContain("    readonly routes: typeof routes;");
  }).pipe(Effect.runPromise));
