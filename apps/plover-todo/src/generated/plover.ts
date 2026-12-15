import type {
  ExplodeLive as server0,
  CollapseLive as server1,
  FragileLive as server2,
  PingLive as server3,
  TicksLive as server4,
} from "#/failures.server.ts";
import type {
  Collapse as service0,
  Explode as service1,
  Fragile as service2,
  Ping as service3,
  Ticks as service4,
} from "#/failures/index.ts";
import type {
  AddTodo as service5,
  ClearTodos as service6,
  ListTodos as service7,
  RemoveTodo as service8,
} from "#/todo/index.ts";
import type {
  ListTodosLive as server5,
  AddTodoLive as server6,
  RemoveTodoLive as server7,
  ClearTodosLive as server8,
} from "#/todos.server.ts";

import type { app } from "#/app.ts";
import type { theme } from "#/theme.ts";

/** @stability experimental */
export type { Register } from "@masseater.dev/plover/register";

declare module "@masseater.dev/plover/register" {
  interface Register {
    readonly remote:
      | typeof service0
      | typeof service1
      | typeof service2
      | typeof service3
      | typeof service4
      | typeof service5
      | typeof service6
      | typeof service7
      | typeof service8;
    readonly server:
      | typeof server0
      | typeof server1
      | typeof server2
      | typeof server3
      | typeof server4
      | typeof server5
      | typeof server6
      | typeof server7
      | typeof server8;
    readonly theme: typeof theme;
  }
}

/** @stability experimental */
export type App = typeof app;
