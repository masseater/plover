import { server } from "@masseater.dev/plover/worker";

import { todoStoreLayer } from "./todo-store.ts";
import { todosApi } from "./todos-api.ts";

/**
 * @hime5 plover-todo.entry.server.worker
 * @stability experimental
 */
export const worker = server({ http: todosApi, layer: todoStoreLayer });
