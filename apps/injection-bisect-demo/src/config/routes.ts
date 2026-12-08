import { Route } from "effect/ui";

/** @stability experimental */
export const AppRoute = Route.union({
  Inspect: Route.make("/"),
  Why: Route.make("/why"),
  Unknown: Route.make("/*"),
});
