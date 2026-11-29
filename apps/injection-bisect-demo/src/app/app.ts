import type { HtmlHead } from "@effect/ui/html";
import { SiteStage, routedSite } from "@masseater.dev/effect-ui";

import { InspectPage } from "#/pages/inspect/index.ts";
import { NotFoundPage } from "#/pages/not-found/index.ts";
import { WHY_COPY, WhyPage } from "#/pages/why/index.ts";
import { AppRoute, COPY } from "#/shared/config/index.ts";
import type { AppRouteType } from "#/shared/config/index.ts";
import { rootHead, siteTitleHead, titleHead } from "#/shared/lib/head.ts";

const pageHeadOf = (route: AppRouteType): readonly HtmlHead.Entry[] =>
  AppRoute.match(route, {
    Inspect: () => siteTitleHead,
    Why: () => titleHead(WHY_COPY.title),
    NotFound: () => titleHead(COPY.notFound),
    Unknown: () => titleHead(COPY.notFound),
  });

/** @stability experimental */
export const App = routedSite({
  routes: AppRoute,
  head: (route) => [...rootHead, ...pageHeadOf(route)],
  page: (html, route) =>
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
});
