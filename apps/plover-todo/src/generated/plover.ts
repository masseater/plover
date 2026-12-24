import type {
  ExplodeLive as server0,
  CollapseLive as server1,
  LingerLive as server2,
  FragileLive as server3,
  PingLive as server4,
  TicksLive as server5,
} from "#/failures.server.ts";
import type {
  Collapse as service0,
  Explode as service1,
  Fragile as service2,
  Linger as service3,
  Ping as service4,
  Ticks as service5,
} from "#/failures/index.ts";
import type {
  AddTodo as service6,
  ClearTodos as service7,
  ListTodos as service8,
  RemoveTodo as service9,
} from "#/todo/index.ts";
import type {
  ListTodosLive as server6,
  AddTodoLive as server7,
  RemoveTodoLive as server8,
  ClearTodosLive as server9,
} from "#/todos.server.ts";

import type { app } from "#/app.ts";
import type { theme } from "#/theme.ts";

/** @stability experimental */
export type { Register } from "@r_masseater/plover/register";

declare module "@r_masseater/plover/register" {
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
      | typeof service8
      | typeof service9;
    readonly server:
      | typeof server0
      | typeof server1
      | typeof server2
      | typeof server3
      | typeof server4
      | typeof server5
      | typeof server6
      | typeof server7
      | typeof server8
      | typeof server9;
    readonly theme: typeof theme;
  }
}

/** @stability experimental */
export type App = typeof app;
