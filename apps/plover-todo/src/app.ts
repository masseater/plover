import { page, pages } from "@masseater.dev/plover";

import { TodoRoute } from "#/config/index.ts";
import {
  AboutPage,
  AccountPage,
  BrokenPage,
  FailuresPage,
  SignInPage,
  TicksPage,
  TodosPage,
} from "#/todos/index.ts";

/** @hime5 plover-todo.app.site */
const SITE = {
  name: "plover-todo",
  lang: "en",
  themeColor: "#0f172a",
  colorScheme: "light",
} as const;

/**
 * @hime5 plover-todo.app.app
 * @stability experimental
 */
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
    Failures: page(FailuresPage, {
      head: () => ({
        title: "Failures",
        description: "Buttons that fail in each way plover reports.",
      }),
    }),
    Ticks: page(TicksPage, {
      head: () => ({ title: "Ticks", description: "A stream that dies after its first numbers." }),
    }),
    SignIn: page(SignInPage, {
      head: () => ({ title: "Sign in", description: "Sign in to the plover sample app." }),
    }),
    Account: page(AccountPage, {
      head: () => ({ title: "Account", description: "Passkeys of the signed-in person." }),
    }),
  },
  notFound: {
    head: { title: "Not found", description: "No page lives at this address." },
    view: (html) => html.main.children(html.h1.attr("id", "missing").children("Not found")),
  },
  error: (html) => html.main.children(html.h1.attr("id", "failed").children("Something broke")),
  site: SITE,
  visibility: "private",
  login: { page: "SignIn" },
  prerender: ["/about"],
});
