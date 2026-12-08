import { ButtonLink, PageHeader } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { COPY, SAMPLE } from "#/features/why/model/copy.ts";
import { AppRoute } from "#/shared/config/index.ts";

const LOOK = {
  kept: "",
  removed: "text-muted-foreground line-through",
} as const;

const example = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "p"> =>
  html.p.class("rounded-lg border p-5 text-sm leading-relaxed").children(
    pipe(
      SAMPLE,
      Arr.map(({ text, kind }) => html.span.key(text).class(LOOK[kind]).children(text)),
    ),
  );

const DEMO_HREF = AppRoute.print(AppRoute.Inspect());

const actions = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "div"> =>
  html.div
    .class("flex flex-wrap gap-3")
    .children(
      ButtonLink({ html, href: DEMO_HREF }).children(COPY.demo),
      ButtonLink({ html, href: COPY.npmUrl, variant: "outline" }).children(COPY.npm),
    );

/** @stability experimental */
export const Intro = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "header"> =>
  PageHeader({ html, title: COPY.title, children: [example(html), actions(html)] });
