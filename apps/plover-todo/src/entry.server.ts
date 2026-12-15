import { server } from "@masseater.dev/plover/worker";
import { Layer } from "effect";

import { todoStoreLayer } from "./todo-store.ts";
import { todosApi } from "./todos-api.ts";
import { todoNotices } from "./todos.server.ts";

/**
 * @hime5 plover-todo.entry.server.worker
 * @stability experimental
 */
export const worker = server({
  http: todosApi,
  layer: Layer.mergeAll(todoStoreLayer, todoNotices),
});
