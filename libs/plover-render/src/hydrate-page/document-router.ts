import { Boolean as Bool, Layer, Option, pipe } from "effect";
import type { Route, Router } from "effect/ui";
import { BrowserRouter } from "effect/ui/html";

import { base } from "#/remotes/index.ts";

import { leavingPage } from "./leaving-page.ts";

const pathOf = (url: string): string => new URL(url, globalThis.location.href).pathname;

const onThisPage = (url: string): boolean => pathOf(url) === globalThis.location.pathname;

const thisPage = (routes: Route.AnyUnion): Route.AnyUnion => {
  const page: Route.AnyUnion = {
    ...routes,
    parse: (url) =>
      pipe(
        routes.parse(url),
        Option.filter(() => onThisPage(url)),
      ),
    resolve: (url) =>
      pipe(
        routes.resolve(url),
        Option.filter(() => onThisPage(url)),
      ),
  };
  Object.setPrototypeOf(page, routes);
  return page;
};

/** @internal */
export const routerOf = (
  routes: Route.AnyUnion,
  published: boolean,
): Layer.Layer<Router.Services> =>
  BrowserRouter.layer({
    routes: Bool.match(published, { onTrue: () => thisPage(routes), onFalse: () => routes }),
    base,
  }).pipe(Layer.merge(leavingPage(routes)));
