import { ButtonLink, PageHeader } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import { verbatim } from "@masseater.dev/plover";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { AppRoute, messages } from "#/config/index.ts";
import { NPM_URL, SAMPLE } from "#/why/copy.ts";

/** @hime5 injection-bisect-demo.intro.look */
const LOOK = {
  kept: "",
  removed: "text-muted-foreground line-through",
} as const;

const example = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "p"> =>
  html.p
    .class("rounded-lg border p-5 text-sm leading-relaxed")
    .attr("translate", "no")
    .children(
      pipe(
        SAMPLE,
        Arr.map(({ text, kind }) => html.span.key(text).class(LOOK[kind]).children(verbatim(text))),
      ),
    );

/** @hime5 injection-bisect-demo.intro.demo-href */
const DEMO_HREF = AppRoute.print(AppRoute.Inspect());

const actions = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "div"> =>
  html.div
    .class("flex flex-wrap gap-3")
    .children(
      ButtonLink({ html, href: DEMO_HREF }).children(messages.text("whyDemo")),
      ButtonLink({ html, href: NPM_URL, variant: "outline" }).children(messages.text("whyNpm")),
    );

/** @stability experimental */
export const Intro = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "header"> =>
  PageHeader({ html, title: messages.text("whyTitle"), children: [example(html), actions(html)] });
