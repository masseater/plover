import { Command, Component } from "@effect/ui";
import { Effect } from "effect";
import { Reactivity } from "effect/reactivity";

import { TODOS } from "./list-todos.ts";

/** @stability experimental */
export const RefreshTodos = Command.make("todo/RefreshTodos", {}, () =>
  Reactivity.invalidate([TODOS]).pipe(Effect.as(Component.noop)),
);
