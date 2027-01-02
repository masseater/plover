import { Boolean as Bool, Layer, Option, pipe } from "effect";
import type { Route, Router } from "effect/ui";
import { BrowserRouter } from "effect/ui/html";

import { base } from "#/remotes/index.ts";

import { leavingPage } from "./leaving-page.ts";

const onThisPage = ({ location }: Window, url: string): boolean =>
  new URL(url, location.href).pathname === location.pathname;

const thisPage = (routes: Route.AnyUnion): Route.AnyUnion => {
  const page: Route.AnyUnion = {
    ...routes,
    parse: (url) =>
      pipe(
        routes.parse(url),
        Option.filter(() => onThisPage(globalThis.window, url)),
      ),
    resolve: (url) =>
      pipe(
        routes.resolve(url),
        Option.filter(() => onThisPage(globalThis.window, url)),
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
