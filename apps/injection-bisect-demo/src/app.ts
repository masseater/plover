import { PathSiteStage } from "@r_masseater/cloudflare-site/path-site-pages";
import { browserSources } from "@r_masseater/injection-bisect";
import { layout, page, pages, verbatim } from "@r_masseater/plover";

import { AppRoute, OPEN_ROUTER_ORIGIN, TITLE, messages } from "#/config/index.ts";
import { InspectPage } from "#/inspect/index.ts";
import { NotFoundPage } from "#/not-found/index.ts";
import { WhyPage } from "#/why/index.ts";

/** @hime5 injection-bisect-demo.app.sources */
const SOURCES = browserSources();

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
  published: true,
  csp: { ...SOURCES, connect: [...SOURCES.connect, OPEN_ROUTER_ORIGIN] },
  prerender: ["/", "/why"],
});
