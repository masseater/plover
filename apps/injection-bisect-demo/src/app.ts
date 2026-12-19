import { PathSiteStage, pathSitePages } from "@masseater.dev/cloudflare-account/path-site-pages";
import { layout, page, pages, verbatim } from "@masseater.dev/plover";
import { BROWSER_SOURCES } from "@r_masseater/injection-bisect";

import { AppRoute, BASE_PATH, TITLE, messages } from "#/config/index.ts";
import { InspectPage } from "#/inspect/index.ts";
import { NotFoundPage } from "#/not-found/index.ts";
import { theme } from "#/theme.ts";
import { WhyPage } from "#/why/index.ts";

/**
 * @hime5 injection-bisect-demo.app.app
 * @stability experimental
 */
export const app = pages(AppRoute, {
  shell: layout(AppRoute, {
    name: "PathSiteStage",
    view: (html, content) => PathSiteStage(html, [content]),
  }),
  pages: {
    Inspect: page(InspectPage, {
      head: () => ({ title: verbatim(TITLE), description: messages.text("description") }),
    }),
    Why: page(WhyPage, {
      head: () => ({ title: messages.text("whyTitle"), description: messages.text("description") }),
    }),
  },
  i18n: messages,
  notFound: {
    head: () => ({ title: messages.text("notFound"), description: messages.text("description") }),
    view: NotFoundPage,
  },
  ...pathSitePages({ basePath: BASE_PATH, name: TITLE, indexed: true, routes: ["/", "/why"] }),
  theme,
  csp: BROWSER_SOURCES,
  prerender: [AppRoute.print(AppRoute.Inspect()), AppRoute.print(AppRoute.Why())],
});
