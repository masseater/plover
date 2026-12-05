import { Route } from "@effect/ui";

/** @stability experimental */
export const TodoRoute = Route.union({
  Home: Route.make("/"),
  About: Route.make("/about"),
  Broken: Route.make("/broken"),
  NotFound: Route.make("/*"),
});
