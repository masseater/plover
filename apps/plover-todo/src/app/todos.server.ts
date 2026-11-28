import { Effect } from "effect";

import { AddTodo, ListTodos, TodoMessage } from "#/entities/todo/index.ts";

import { TodoStore } from "./todo-store.ts";

/** @stability experimental */
export const ListTodosLive = ListTodos.toLayer(
  Effect.gen(function* build() {
    const store = yield* TodoStore;
    return (): Effect.Effect<readonly string[]> => store.list;
  }),
);

/** @stability experimental */
export const AddTodoLive = AddTodo.toLayer(
  Effect.gen(function* build() {
    const store = yield* TodoStore;
    return ({ title }: Readonly<{ title: string }>): Effect.Effect<typeof TodoMessage.Type> =>
      store.add(title).pipe(Effect.as(TodoMessage.AddedTodo({ title })));
  }),
);
