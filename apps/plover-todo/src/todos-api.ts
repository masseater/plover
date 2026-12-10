import { Effect, Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { TodoStore } from "./todo-store.ts";

/**
 * @hime5 plover-todo.todos-api.todos-api
 * @internal
 */
export const todosApi = Layer.effectDiscard(
  Effect.gen(function* routes() {
    const router = yield* HttpRouter.HttpRouter;
    const store = yield* TodoStore;
    yield* router.add(
      "GET",
      "/api/todos",
      store.list.pipe(Effect.flatMap(HttpServerResponse.json), Effect.orDie),
    );
  }),
);
