import { Route } from "effect/ui";

/**
 * @hime5 plover-todo.routes.todo-route
 * @stability experimental
 */
export const TodoRoute = Route.union({
  Home: Route.make("/"),
  About: Route.make("/about"),
  Broken: Route.make("/broken"),
  Failures: Route.make("/failures"),
  Ticks: Route.make("/ticks"),
  Parts: Route.make("/parts"),
  Stage: Route.make("/stage"),
  Story: Route.make("/story"),
  SignIn: Route.make("/sign-in"),
  Account: Route.make("/account"),
  NotFound: Route.make("/*"),
});
