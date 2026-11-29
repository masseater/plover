import { Route } from "@effect/ui";

/** @stability experimental */
export const AppRoute = Route.union({
  Inspect: Route.make("/"),
  Why: Route.make("/why"),
  NotFound: Route.make("/404"),
  Unknown: Route.make("/*"),
});

/** @stability experimental */
export type AppRouteType = typeof AppRoute.Type;
