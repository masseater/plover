import { Array as Arr, Effect, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { parseServerFile } from "./server-files.ts";
import type { ServerFile } from "./server-files.ts";

/** @hime5 plover.server-files.test.file */
const FILE = "/app/src/todos.server.ts";

/** @hime5 plover.server-files.test.import */
const IMPORT = 'import { ListTodos } from "#/entities/todo/index.ts";';

const parsed = (
  lines: readonly string[],
): Effect.Effect<ServerFile | { readonly message: string }> =>
  parseServerFile({ file: FILE, code: pipe(lines, Arr.join("\n")) }).pipe(
    Effect.match({
      onFailure: ({ message }): { readonly message: string } => ({ message }),
      onSuccess: (found): ServerFile => found,
    }),
  );

test("an exported toLayer call names the layer and the imported service it implements", () =>
  Effect.gen(function* exported() {
    const found = yield* parsed([IMPORT, "export const ListTodosLive = ListTodos.toLayer(build);"]);

    expect(found).toStrictEqual({
      file: FILE,
      layers: ["ListTodosLive"],
      services: [{ source: "#/entities/todo/index.ts", name: "ListTodos" }],
    });
  }).pipe(Effect.runPromise));

test("a toLayer call outside an exported const or on a service that is not imported fails the build", () =>
  Effect.gen(function* rejected() {
    const hidden = yield* parsed([IMPORT, "const ListTodosLive = ListTodos.toLayer(build);"]);
    const local = yield* parsed(["export const ListTodosLive = ListTodos.toLayer(build);"]);

    expect({ hidden, local }).toStrictEqual({
      hidden: {
        message:
          "ListTodos.toLayer is not part of an exported const. Export the layer, as in export const ListTodosLive = ListTodos.toLayer(...).",
      },
      local: {
        message:
          "ListTodos.toLayer implements a service that is not imported by name. Define ListTodos in a module the browser can import, and import it here.",
      },
    });
  }).pipe(Effect.runPromise));

test("a .server.ts file is parsed as TypeScript, so a type assertion with angle brackets is accepted", () =>
  Effect.gen(function* asserted() {
    const found = yield* parsed([
      IMPORT,
      "export const ListTodosLive = ListTodos.toLayer(<never>build);",
    ]);

    expect(found).toStrictEqual({
      file: FILE,
      layers: ["ListTodosLive"],
      services: [{ source: "#/entities/todo/index.ts", name: "ListTodos" }],
    });
  }).pipe(Effect.runPromise));
