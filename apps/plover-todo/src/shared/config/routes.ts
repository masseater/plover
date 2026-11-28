import { Route } from "@effect/ui";

/** @stability experimental */
export const TodoRoute = Route.union({ Home: Route.make("/"), NotFound: Route.make("/*") });
