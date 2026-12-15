import type { HtmlElement } from "@masseater.dev/plover/ui";
import { Page } from "@masseater.dev/plover/ui";
import { Schema } from "effect";
import { Html } from "effect/ui/html";

import { Intro } from "./intro.ts";
import { Results } from "./results-view.ts";
import { Usage } from "./usage.ts";

const whyView = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "main"> =>
  Page(html.main, { width: "sm", gap: "xl", padding: "xl" }).children(
    Intro(html),
    Results(html),
    Usage(html),
  );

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
