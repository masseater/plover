import { makeAgent, registerWebMcp } from "@r_masseater/dorvelin/agent";
import { page, pages, verbatim } from "@r_masseater/plover";
import { Heading, Main } from "@r_masseater/plover/ui";

import {
  AboutPage,
  AccountPage,
  BrokenPage,
  FailuresPage,
  SignInPage,
  TicksPage,
  TodosPage,
} from "#/draw-pages/index.ts";
import { PartsPage } from "#/parts/index.ts";
import { TodoRoute } from "#/routes/index.ts";
import { StagePage } from "#/stage/index.ts";
import { StoryPage } from "#/story/index.ts";

import { messages } from "./messages.ts";
import { theme } from "./theme.ts";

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
    Parts: page(PartsPage, {
      head: () => ({ title: text("parts"), description: text("partsDescription") }),
    }),
    Stage: page(StagePage, {
      head: () => ({ title: text("stage"), description: text("stageDescription") }),
    }),
    Story: page(StoryPage, {
      head: () => ({ title: text("story"), description: text("storyDescription") }),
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
      Main(html).children(
        Heading(html, { level: 1 }).attr("id", "missing").children(text("notFound")),
      ),
  },
  site: SITE,
  theme,
  i18n: messages,
  visibility: "private",
  agent: registerWebMcp(makeAgent()),
  login: { page: "SignIn" },
  prerender: ["/about"],
});
