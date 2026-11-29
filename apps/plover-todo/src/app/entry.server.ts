import { server } from "@masseater.dev/plover/worker";

import { TodosPage } from "#/pages/todos/index.ts";
import { TodoRoute } from "#/shared/config/index.ts";

import { TodoStore } from "./todo-store.ts";
import { todosApi } from "./todos-api.ts";

/** @stability experimental */
export const worker = server({
  pages: { root: TodosPage, routes: TodoRoute },
  http: todosApi,
  layer: TodoStore.layer,
});
