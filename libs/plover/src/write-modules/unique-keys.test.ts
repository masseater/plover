import { Effect, Exit } from "effect";
import { expect, test } from "vite-plus/test";

import { uniqueKeys } from "./unique-keys.ts";

/** @hime5 plover.unique-keys.test.list-todos */
const LIST_TODOS = {
  id: "/app/src/entities/todo/index.ts",
  name: "ListTodos",
  source: "#/entities/todo/index.ts",
};

test("services with different class names pass", () =>
  Effect.gen(function* distinct() {
    const exit = yield* Effect.exit(uniqueKeys([LIST_TODOS, { ...LIST_TODOS, name: "AddTodo" }]));

    expect(Exit.isSuccess(exit)).toBe(true);
  }).pipe(Effect.runPromise));

test("two services that share a class name fail the build with both places named", () =>
  Effect.gen(function* shared() {
    const error = yield* Effect.flip(
      uniqueKeys([
        LIST_TODOS,
        {
          ...LIST_TODOS,
          id: "/app/src/entities/memo/index.ts",
          source: "#/entities/memo/index.ts",
        },
      ]),
    );

    expect(error.message).toContain("ListTodos");
    expect(error.message).toContain("#/entities/todo/index.ts");
    expect(error.message).toContain("#/entities/memo/index.ts");
  }).pipe(Effect.runPromise));
