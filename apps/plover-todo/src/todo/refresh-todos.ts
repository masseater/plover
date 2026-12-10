import { Effect } from "effect";
import { Reactivity } from "effect/reactivity";
import { Command, Component } from "effect/ui";

import { TODOS } from "./list-todos.ts";

/**
 * @hime5 plover-todo.refresh-todos.refresh-todos
 * @stability experimental
 */
export const RefreshTodos = Command.make("todo/RefreshTodos", {}, () =>
  Reactivity.invalidate([TODOS]).pipe(Effect.as(Component.noop)),
);
