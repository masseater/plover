import type { View } from "@effect/ui";

import type { App, Definition, PageRoutes } from "#/shared/model/index.ts";

import { shellOf } from "./shell.ts";

/** @stability experimental */
export const pages = <
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends PageRoutes,
>(
  definition: Definition<Name, Model, Msg, Events, Elements, Routes>,
): App<Routes["Type"]> => {
  const { root, routes, site, head, error, visibility, ...served } = definition;
  return {
    ...served,
    root: shellOf({
      root,
      routes,
      site,
      headOf: head,
      error,
      visibility,
      transitionTypes: served.transitionTypes,
    }),
    routes,
    site,
    headOf: head,
    visibility,
  };
};
