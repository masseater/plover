import { hydrate } from "@masseater.dev/plover/client";
import { Effect } from "effect";

import { TodosPage } from "#/pages/todos/index.ts";
import { TodoRoute } from "#/shared/config/index.ts";

Effect.runFork(hydrate({ app: TodosPage, routes: TodoRoute }));
