import { pathSitePages } from "@masseater.dev/cloudflare-account/path-site-pages";
import { SiteStage, STAGE_SOURCES } from "@masseater.dev/effect-ui";
import { layout, page, pages } from "@masseater.dev/plover";
import { BROWSER_SOURCES } from "@r_masseater/injection-bisect";

import { AppRoute, BASE_PATH, COPY } from "#/config/index.ts";
import { InspectPage } from "#/inspect/index.ts";
import { NotFoundPage } from "#/not-found/index.ts";
import { WHY_COPY, WhyPage } from "#/why/index.ts";

/**
 * @hime5 injection-bisect-demo.app.app
 * @stability experimental
 */
export const app = pages(AppRoute, {
  shell: layout(AppRoute, {
    name: "SiteStage",
    view: (html, content) => SiteStage({ html, children: [content] }),
  }),
  pages: {
    Inspect: page(InspectPage, {
      head: () => ({ title: COPY.title, description: COPY.description }),
    }),
    Why: page(WhyPage, { head: () => ({ title: WHY_COPY.title, description: COPY.description }) }),
  },
  notFound: { head: { title: COPY.notFound, description: COPY.description }, view: NotFoundPage },
  ...pathSitePages({ basePath: BASE_PATH, name: COPY.title, indexed: true }),
  csp: { ...STAGE_SOURCES, ...BROWSER_SOURCES },
  prerender: [AppRoute.print(AppRoute.Inspect()), AppRoute.print(AppRoute.Why())],
});
