import { pages } from "@masseater.dev/plover";

import { TodosPage } from "#/pages/todos/index.ts";
import { TodoRoute } from "#/shared/config/index.ts";

const SITE = {
  name: "plover-todo",
  lang: "en",
  themeColor: "#0f172a",
  colorScheme: "light",
} as const;

/** @stability experimental */
export const app = pages({
  root: TodosPage,
  routes: TodoRoute,
  site: SITE,
  head: (route) =>
    TodoRoute.match(route, {
      Home: () => ({ title: SITE.name, description: "Todos kept by the plover sample app." }),
      About: () => ({ title: "About", description: "What the plover sample app proves." }),
      Broken: () => ({ title: "Broken", description: "A page whose view fails on purpose." }),
      NotFound: () => ({ title: "Not found", description: "No page lives at this address." }),
      Unknown: () => ({ title: "Not found", description: "No page lives at this address." }),
    }),
  error: (html) => html.main.children(html.h1.attr("id", "failed").children("Something broke")),
  visibility: "private",
  prerender: ["/about"],
});
