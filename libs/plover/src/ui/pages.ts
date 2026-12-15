import { Option, pipe } from "effect";

import type { App, Definition, Login, LoginPage, PageRoutes, WithNotFound } from "#/model/index.ts";

import { contentOf, headOf, missingOf, prefetchOf } from "./root.ts";
import { shellOf } from "./shell.ts";

const loginOf = <Routes extends PageRoutes>(
  routes: Routes,
  login: Login<Routes> | undefined,
): Readonly<{ login?: LoginPage }> =>
  pipe(
    Option.fromUndefinedOr(login),
    Option.match({
      onNone: () => ({}),
      onSome: ({ page }) => ({
        login: {
          path: pipe(
            Option.fromUndefinedOr(routes.routes[page]),
            Option.match({ onNone: () => "/", onSome: ({ path }) => path }),
          ),
        },
      }),
    }),
  );

/** @stability experimental */
export const pages = <Routes extends PageRoutes>(
  routes: Routes & WithNotFound<Routes>,
  definition: Definition<Routes>,
): App<Routes["Type"]> => {
  const {
    shell,
    pages: map,
    notFound,
    site,
    theme,
    error,
    visibility,
    login,
    ...served
  } = definition;
  const parts = { pages: map, notFound };
  const page = headOf<Routes["Type"]>(parts);
  return {
    ...served,
    root: shellOf({
      content: contentOf({ shell: Option.fromUndefinedOr(shell), ...parts }),
      prefetch: prefetchOf(routes, map),
      routes,
      site,
      theme,
      i18n: definition.i18n,
      headOf: page,
      error,
      visibility,
      transitionTypes: served.transitionTypes,
    }),
    routes,
    site,
    theme,
    headOf: page,
    missing: missingOf(map),
    visibility,
    ...loginOf(routes, login),
  };
};
