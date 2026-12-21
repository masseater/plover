import { Route } from "effect/ui";

/**
 * @hime5 injection-bisect-demo.routes.app-route
 * @stability experimental
 */
export const AppRoute = Route.union({
  Inspect: Route.make("/"),
  Why: Route.make("/why"),
  Unknown: Route.make("/*"),
});
