import { Option } from "effect";

import type { App, Definition, PageRoutes, WithNotFound } from "#/shared/model/index.ts";

import { contentOf, headOf, missingOf, prefetchOf } from "./root.ts";
import { shellOf } from "./shell.ts";

/** @stability experimental */
export const pages = <Routes extends PageRoutes>(
  routes: Routes & WithNotFound<Routes>,
  definition: Definition<Routes>,
): App<Routes["Type"]> => {
  const { shell, pages: map, notFound, site, error, visibility, ...served } = definition;
  const parts = { pages: map, notFound };
  const page = headOf<Routes["Type"]>(parts);
  return {
    ...served,
    root: shellOf({
      content: contentOf({ shell: Option.fromUndefinedOr(shell), ...parts }),
      prefetch: prefetchOf(routes, map),
      routes,
      site,
      headOf: page,
      error,
      visibility,
      transitionTypes: served.transitionTypes,
    }),
    routes,
    site,
    headOf: page,
    missing: missingOf(map),
    visibility,
  };
};
