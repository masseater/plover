import type {
  App,
  Definition,
  Login,
  LoginPage,
  PageRoutes,
  Visibility,
  WithLedger,
  WithNotFound,
} from "@r_masseater/plover-model/app-definition";
import { Option, pipe } from "effect";

import { chunkOf, contentOf, everyPageOf, headOf, missingOf, prefetchOf } from "./root.ts";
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
export const pages = <Routes extends PageRoutes, const Shown extends Visibility>(
  routes: Routes & WithNotFound<Routes>,
  definition: Definition<Routes> & Readonly<{ visibility: Shown }> & WithLedger<Routes, Shown>,
): App<Routes["Type"]> => {
  const declared: Definition<Routes> = definition;
  const { shell, pages: map, notFound, site, theme, visibility, login, ...served } = declared;
  const parts = { pages: map, notFound };
  const page = headOf<Routes["Type"]>(parts);
  const chunk = chunkOf(map);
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
      chunkOf: chunk,
      visibility,
      transitionTypes: served.transitionTypes,
    }),
    routes,
    site,
    theme,
    headOf: page,
    missing: missingOf(map),
    chunkOf: chunk,
    everyPage: everyPageOf(map),
    visibility,
    ...loginOf(routes, login),
  };
};
