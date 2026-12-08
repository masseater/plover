import { Effect, Metric } from "effect";

import { AddTodo, ListTodos, TodoMessage } from "#/shared/todo/index.ts";

import { TodoStore } from "./todo-store.ts";

/** @stability experimental */
export const ListTodosLive = ListTodos.toLayer(
  Effect.gen(function* build() {
    const store = yield* TodoStore;
    return (): Effect.Effect<readonly string[]> => store.list;
  }),
);

const ADDED = 1;

const added = Metric.counter("todo.added", {
  description: "Todos the app added, recorded by the app itself next to plover's own metrics",
  incremental: true,
});

/** @stability experimental */
export const AddTodoLive = AddTodo.toLayer(
  Effect.gen(function* build() {
    const store = yield* TodoStore;
    return ({ title }: Readonly<{ title: string }>): Effect.Effect<typeof TodoMessage.Type> =>
      store
        .add(title)
        .pipe(
          Effect.andThen(Metric.update(added, ADDED)),
          Effect.as(TodoMessage.AddedTodo({ title })),
        );
  }),
);
