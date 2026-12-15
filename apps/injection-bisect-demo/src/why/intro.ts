import { verbatim } from "@masseater.dev/plover";
import { ButtonLink, Cluster, PageHeader, Surface, Text } from "@masseater.dev/plover/ui";
import type { HtmlElement } from "@masseater.dev/plover/ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { AppRoute, messages } from "#/config/index.ts";
import { NPM_URL, SAMPLE } from "#/why/copy.ts";

const example = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "p"> =>
  Text(Surface(html.p, { padding: "md" }), { size: "sm" })
    .attr("translate", "no")
    .children(
      pipe(
        SAMPLE,
        Arr.map(({ text, kind }) =>
          Text(html.span, { quiet: kind === "removed", struck: kind === "removed" })
            .key(text)
            .children(verbatim(text)),
        ),
      ),
    );

/** @hime5 injection-bisect-demo.intro.demo-href */
const DEMO_HREF = AppRoute.print(AppRoute.Inspect());

const actions = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "div"> =>
  Cluster(html.div, { gap: "sm" }).children(
    ButtonLink(html, { href: DEMO_HREF }).children(messages.text("whyDemo")),
    ButtonLink(html, { href: NPM_URL, variant: "outline" }).children(messages.text("whyNpm")),
  );

/** @stability experimental */
export const Intro = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "header"> =>
  PageHeader(html, {
    title: [messages.text("whyTitle")],
    children: [example(html), actions(html)],
  });
