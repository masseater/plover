/// <reference path="../../node_modules/.plover/site-config.d.ts" />

import type { ListOrders as service0 } from "#/draw-pages/orders/list-orders.ts";
import type { ListOrdersLive as server0 } from "#/draw-pages/orders/orders.server.ts";
import type { Collapse as service1 } from "#/failures/collapse.ts";
import type { Explode as service2 } from "#/failures/explode.ts";
import type {
  ExplodeLive as server1,
  CollapseLive as server2,
  LingerLive as server3,
  FragileLive as server4,
  PingLive as server5,
  TicksLive as server6,
} from "#/failures/failures.server.ts";
import type { Fragile as service3 } from "#/failures/fragile.ts";
import type { Linger as service4 } from "#/failures/linger.ts";
import type { Ping as service5 } from "#/failures/ping.ts";
import type { SlowLive as server7 } from "#/failures/slow.server.ts";
import type { Slow as service6 } from "#/failures/slow.ts";
import type { Ticks as service7 } from "#/failures/ticks.ts";
import type { TodoRoute as routes } from "#/routes/index.ts";
import type { AddTodo as service8 } from "#/todo/add-todo.ts";
import type { ClearTodos as service9 } from "#/todo/clear-todos.ts";
import type { ListTodos as service10 } from "#/todo/list-todos.ts";
import type { RemoveTodo as service11 } from "#/todo/remove-todo.ts";
import type {
  ListTodosLive as server8,
  AddTodoLive as server9,
  RemoveTodoLive as server10,
  ClearTodosLive as server11,
} from "#/todo/todos.server.ts";

import type { app } from "#/app.ts";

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
      | typeof service9
      | typeof service10
      | typeof service11;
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
      | typeof server9
      | typeof server10
      | typeof server11;
    readonly routes: typeof routes;
  }
}

/** @stability experimental */
export type App = typeof app;
