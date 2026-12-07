import { pathSitePages } from "@masseater.dev/cloudflare-account/path-site-pages";
import { SiteStage, STAGE_SOURCES } from "@masseater.dev/effect-ui";
import { pages, routed } from "@masseater.dev/plover";
import type { PageHead } from "@masseater.dev/plover";
import { BROWSER_SOURCES } from "@r_masseater/injection-bisect";

import { InspectPage } from "#/pages/inspect/index.ts";
import { NotFoundPage } from "#/pages/not-found/index.ts";
import { WHY_COPY, WhyPage } from "#/pages/why/index.ts";
import { AppRoute, BASE_PATH, COPY } from "#/shared/config/index.ts";
import type { AppRouteType } from "#/shared/config/index.ts";

const headOf = (route: AppRouteType): PageHead => ({
  title: AppRoute.match(route, {
    Inspect: () => COPY.title,
    Why: () => WHY_COPY.title,
    NotFound: () => COPY.notFound,
    Unknown: () => COPY.notFound,
  }),
  description: COPY.description,
});

const App = routed(AppRoute, (html, route) =>
  SiteStage({
    html,
    children: [
      AppRoute.match(route, {
        Inspect: () => html.keepAlive((kept) => InspectPage(kept, { key: "inspect" })),
        Why: () => WhyPage(html),
        NotFound: () => NotFoundPage(html),
        Unknown: () => NotFoundPage(html),
      }),
    ],
  }),
);

/** @stability experimental */
export const app = pages({
  root: App,
  routes: AppRoute,
  ...pathSitePages({ basePath: BASE_PATH, name: COPY.title, indexed: true }),
  head: headOf,
  csp: { ...STAGE_SOURCES, ...BROWSER_SOURCES },
  prerender: [AppRoute.print(AppRoute.Inspect()), AppRoute.print(AppRoute.Why())],
});
