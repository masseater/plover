import type { ListTodosLive as server0, AddTodoLive as server1 } from "#/app/todos.server.ts";
import type { AddTodo as service0, ListTodos as service1 } from "#/entities/todo/index.ts";

import type { app } from "#/app/app.ts";

/** @stability experimental */
export type { Register } from "@masseater.dev/plover/register";

declare module "@masseater.dev/plover/register" {
  interface Register {
    readonly remote: typeof service0 | typeof service1;
    readonly server: typeof server0 | typeof server1;
  }
}

/** @stability experimental */
export type App = typeof app;
