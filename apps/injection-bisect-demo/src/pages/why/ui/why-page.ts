import type { Html } from "@effect/ui/html";
import type { HtmlElement } from "@masseater.dev/effect-ui";

import { Intro } from "./intro.ts";
import { Results } from "./results.ts";
import { Usage } from "./usage.ts";

/** @stability experimental */
export const WhyPage = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "main"> =>
  html.main
    .class("vt-match mx-auto flex w-full max-w-2xl flex-col gap-14 px-4 py-12 md:px-8")
    .children(Intro(html), Results(html), Usage(html));
