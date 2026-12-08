import type { HtmlElement } from "@masseater.dev/effect-ui";
import { Schema } from "effect";
import { Html } from "effect/ui/html";

import { Intro } from "./intro.ts";
import { Results } from "./results-view.ts";
import { Usage } from "./usage.ts";

const whyView = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "main"> =>
  html.main
    .class("vt-match mx-auto flex w-full max-w-2xl flex-col gap-14 px-4 py-12 md:px-8")
    .children(Intro(html), Results(html), Usage(html));

/** @stability experimental */
export const WhyPage = Html.component({
  name: "WhyPage",
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: (step) => step.model,
  view: whyView,
});
