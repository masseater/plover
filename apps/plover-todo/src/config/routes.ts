import { Route } from "effect/ui";

/**
 * @hime5 plover-todo.routes.todo-route
 * @stability experimental
 */
export const TodoRoute = Route.union({
  Home: Route.make("/"),
  About: Route.make("/about"),
  Broken: Route.make("/broken"),
  SignIn: Route.make("/sign-in"),
  Account: Route.make("/account"),
  NotFound: Route.make("/*"),
});
