import { Notifier, notifierLayer, transactionalNotice } from "@r_masseater/plover/compliance";
import { Effect, Metric } from "effect";

import { AddTodo } from "./add-todo.ts";
import { ClearTodos } from "./clear-todos.ts";
import { ListTodos } from "./list-todos.ts";
import { RemoveTodo } from "./remove-todo.ts";
import { TodoMessage } from "./todo-message.ts";
import { TodoStore } from "./todo-store.ts";

type TransactionalNotice = ReturnType<typeof transactionalNotice>;

/**
 * @hime5 plover-todo.todos.server.list-todos-live
 * @stability experimental
 */
export const ListTodosLive = ListTodos.toLayer(
  Effect.gen(function* build() {
    const store = yield* TodoStore;
    return (): Effect.Effect<readonly string[]> => store.list;
  }),
);

/** @hime5 plover-todo.todos.server.added */
const ADDED = 1;

/** @hime5 plover-todo.todos.server.owner-inbox */
const OWNER_INBOX = "owner@plover-todo.invalid";

/**
 * @hime5 plover-todo.todos.server.todo-notices
 * @stability experimental
 */
export const todoNotices = notifierLayer(() =>
  Effect.die(new Error("plover-todo has no mail service")),
);

const addedNotice = (title: string): TransactionalNotice =>
  transactionalNotice({ to: OWNER_INBOX, subject: "Todo added", text: title });

/** @hime5 plover-todo.todos.server.added-counter */
const added = Metric.counter("todo.added", {
  description: "Todos the app added, recorded by the app itself next to plover's own metrics",
  incremental: true,
});

/**
 * @hime5 plover-todo.todos.server.add-todo-live
 * @stability experimental
 */
export const AddTodoLive = AddTodo.toLayer(
  Effect.gen(function* build() {
    const store = yield* TodoStore;
    const notify = yield* Notifier;
    const announced = (title: string): Effect.Effect<void> => notify(addedNotice(title));
    return ({ title }: Readonly<{ title: string }>): Effect.Effect<typeof TodoMessage.Type> =>
      store
        .add(title)
        .pipe(
          Effect.andThen(Metric.update(added, ADDED)),
          Effect.andThen(announced(title)),
          Effect.as(TodoMessage.AddedTodo({ title })),
        );
  }),
);

/**
 * @hime5 plover-todo.todos.server.remove-todo-live
 * @stability experimental
 */
export const RemoveTodoLive = RemoveTodo.toLayer(
  Effect.gen(function* build() {
    const store = yield* TodoStore;
    return ({ title }: Readonly<{ title: string }>): Effect.Effect<typeof TodoMessage.Type> =>
      store.remove(title).pipe(Effect.as(TodoMessage.RemovedTodo({ title })));
  }),
);

/**
 * @hime5 plover-todo.todos.server.clear-todos-live
 * @stability experimental
 */
export const ClearTodosLive = ClearTodos.toLayer(
  Effect.gen(function* build() {
    const store = yield* TodoStore;
    return (): Effect.Effect<typeof TodoMessage.Type> =>
      store.clear.pipe(Effect.as(TodoMessage.ClearedTodos()));
  }),
);
