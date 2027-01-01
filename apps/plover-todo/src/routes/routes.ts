import { Route } from "effect/ui";

import { ORDER_SEARCH } from "./order-search.ts";

/**
 * @hime5 plover-todo.routes.todo-route
 * @stability experimental
 */
export const TodoRoute = Route.union({
  Home: Route.make("/"),
  About: Route.make("/about"),
  Broken: Route.make("/broken"),
  Failures: Route.make("/failures"),
  Slow: Route.make("/slow"),
  Ticks: Route.make("/ticks"),
  Orders: Route.make("/orders", { search: ORDER_SEARCH }),
  Parts: Route.make("/parts"),
  Stage: Route.make("/stage"),
  Story: Route.make("/story"),
  SignIn: Route.make("/sign-in"),
  Account: Route.make("/account"),
  NotFound: Route.make("/*"),
});
