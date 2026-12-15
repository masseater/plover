import { page, pages, verbatim } from "@masseater.dev/plover";
import { Heading } from "@masseater.dev/plover/ui";

import { TodoRoute } from "#/config/index.ts";
import { messages } from "#/messages.ts";
import { theme } from "#/theme.ts";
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
const SITE = { name: "plover-todo" } as const;

const { text } = messages;

/**
 * @hime5 plover-todo.app.app
 * @stability experimental
 */
export const app = pages(TodoRoute, {
  pages: {
    Home: page(TodosPage, {
      head: () => ({ title: verbatim(SITE.name), description: text("homeDescription") }),
    }),
    About: page(AboutPage, {
      head: () => ({ title: text("about"), description: text("aboutDescription") }),
    }),
    Broken: page(BrokenPage, {
      head: () => ({ title: text("broken"), description: text("brokenDescription") }),
    }),
    Failures: page(FailuresPage, {
      head: () => ({ title: text("failures"), description: text("failuresDescription") }),
    }),
    Ticks: page(TicksPage, {
      head: () => ({ title: text("ticks"), description: text("ticksDescription") }),
    }),
    SignIn: page(SignInPage, {
      head: () => ({ title: text("signIn"), description: text("signInDescription") }),
    }),
    Account: page(AccountPage, {
      head: () => ({ title: text("account"), description: text("accountDescription") }),
    }),
  },
  notFound: {
    head: () => ({ title: text("notFound"), description: text("notFoundDescription") }),
    view: (html) =>
      html.main.children(
        Heading(html, { level: 1 }).attr("id", "missing").children(text("notFound")),
      ),
  },
  error: (html) =>
    html.main.children(Heading(html, { level: 1 }).attr("id", "failed").children(text("failed"))),
  site: SITE,
  theme,
  i18n: messages,
  visibility: "private",
  login: { page: "SignIn" },
  prerender: ["/about"],
});
