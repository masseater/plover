import { server } from "@masseater.dev/plover/worker";

import { TodoStore } from "./todo-store.ts";
import { todosApi } from "./todos-api.ts";

/** @stability experimental */
export const worker = server({ http: todosApi, layer: TodoStore.layer });
