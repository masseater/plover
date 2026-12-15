import { Array as Arr, Context, Effect, Layer, Ref, pipe } from "effect";

export class TodoStore extends Context.Service<
  TodoStore,
  {
    readonly list: Effect.Effect<readonly string[]>;
    readonly add: (title: string) => Effect.Effect<void>;
    readonly remove: (title: string) => Effect.Effect<void>;
    readonly clear: Effect.Effect<void>;
    readonly collapse: Effect.Effect<void>;
    readonly collapsed: Effect.Effect<boolean>;
  }
>()("plover-todo/todo-store/TodoStore") {}

/** @hime5 plover-todo.todo-store.todo-store-layer */
export const todoStoreLayer = Layer.effect(
  TodoStore,
  Effect.all([Ref.make<readonly string[]>(["first"]), Ref.make(false)], { concurrency: 1 }).pipe(
    Effect.map(([todos, collapsed]) => ({
      list: Ref.get(todos),
      add: (title: string): Effect.Effect<void> => Ref.update(todos, (items) => [...items, title]),
      remove: (title: string): Effect.Effect<void> =>
        Ref.update(todos, (items) =>
          pipe(
            items,
            Arr.filter((item) => item !== title),
          ),
        ),
      clear: Ref.set(todos, []),
      collapse: Ref.set(collapsed, true),
      collapsed: Ref.getAndSet(collapsed, false),
    })),
  ),
);
