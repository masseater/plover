import { pages } from "@masseater.dev/plover";

import { TodosPage } from "#/pages/todos/index.ts";
import { TodoRoute } from "#/shared/config/index.ts";

/** @stability experimental */
export const app = pages({ root: TodosPage, routes: TodoRoute, prerender: ["/about"] });
