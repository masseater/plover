import { page, pages } from "@masseater.dev/plover";

import { AboutPage, BrokenPage, TodosPage } from "#/features/todos/index.ts";
import { TodoRoute } from "#/shared/config/index.ts";

const SITE = {
  name: "plover-todo",
  lang: "en",
  themeColor: "#0f172a",
  colorScheme: "light",
} as const;

/** @stability experimental */
export const app = pages(TodoRoute, {
  pages: {
    Home: page(TodosPage, {
      head: () => ({ title: SITE.name, description: "Todos kept by the plover sample app." }),
    }),
    About: page(AboutPage, {
      head: () => ({ title: "About", description: "What the plover sample app proves." }),
    }),
    Broken: page(BrokenPage, {
      head: () => ({ title: "Broken", description: "A page whose view fails on purpose." }),
    }),
  },
  notFound: {
    head: { title: "Not found", description: "No page lives at this address." },
    view: (html) => html.main.children(html.h1.attr("id", "missing").children("Not found")),
  },
  error: (html) => html.main.children(html.h1.attr("id", "failed").children("Something broke")),
  site: SITE,
  visibility: "private",
  prerender: ["/about"],
});
