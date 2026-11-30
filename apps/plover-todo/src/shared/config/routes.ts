import { Route } from "@effect/ui";

/** @stability experimental */
export const TodoRoute = Route.union({
  Home: Route.make("/"),
  About: Route.make("/about"),
  NotFound: Route.make("/*"),
});
