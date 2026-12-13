import { Context, Effect, Layer, Ref } from "effect";

export class TodoStore extends Context.Service<
  TodoStore,
  {
    readonly list: Effect.Effect<readonly string[]>;
    readonly add: (title: string) => Effect.Effect<void>;
  }
>()("plover-todo/todo-store/TodoStore") {}

/** @hime5 plover-todo.todo-store.todo-store-layer */
export const todoStoreLayer = Layer.effect(
  TodoStore,
  Ref.make<readonly string[]>(["first"]).pipe(
    Effect.map((todos) => ({
      list: Ref.get(todos),
      add: (title: string): Effect.Effect<void> => Ref.update(todos, (items) => [...items, title]),
    })),
  ),
);
