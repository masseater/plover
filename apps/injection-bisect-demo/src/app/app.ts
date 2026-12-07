import { FailedPage, SiteStage, STAGE_SOURCES } from "@masseater.dev/effect-ui";
import { pages, routed } from "@masseater.dev/plover";
import type { PageHead } from "@masseater.dev/plover";
import { BROWSER_SOURCES } from "@r_masseater/injection-bisect";
import { portfolio } from "@r_masseater/masseater-utils/ui/portfolio";

import { InspectPage } from "#/pages/inspect/index.ts";
import { NotFoundPage } from "#/pages/not-found/index.ts";
import { WHY_COPY, WhyPage } from "#/pages/why/index.ts";
import { AppRoute, BASE_PATH, COPY } from "#/shared/config/index.ts";
import type { AppRouteType } from "#/shared/config/index.ts";

const SITE = {
  name: COPY.title,
  lang: "ja",
  themeColor: "#ffffff",
  colorScheme: "light",
} as const;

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
  site: SITE,
  head: headOf,
  error: FailedPage,
  visibility: { origin: portfolio.url, image: `${BASE_PATH}/og.png`, indexed: true },
  published: true,
  csp: { ...STAGE_SOURCES, ...BROWSER_SOURCES },
  prerender: [AppRoute.print(AppRoute.Inspect()), AppRoute.print(AppRoute.Why())],
});
