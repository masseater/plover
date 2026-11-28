import { serve } from "@masseater.dev/plover/worker";

import { TodosPage } from "#/pages/todos/index.ts";
import { TodoRoute } from "#/shared/config/index.ts";

import { TodoStore } from "./todo-store.ts";

/** @stability experimental */
export const worker = serve({ app: TodosPage, routes: TodoRoute, layer: TodoStore.layer });
