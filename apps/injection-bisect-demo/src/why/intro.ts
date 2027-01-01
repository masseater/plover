import { verbatim } from "@r_masseater/plover";
import { ButtonLink, Cluster, PageHeader, Surface, Text } from "@r_masseater/plover/ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import { NPM_URL, SAMPLE } from "#/why/copy.ts";

const example = <Msg>(html: Html.H<Msg>): ReturnType<Html.H<Msg>["p"]["attr"]> =>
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

const actions = <Msg>(html: Html.H<Msg>): ReturnType<Html.H<Msg>["div"]["attr"]> =>
  Cluster(html.div, { gap: "sm" }).children(
    ButtonLink(html, { href: "/" }).children(messages.text("whyDemo")),
    ButtonLink(html, { href: NPM_URL, external: true, variant: "outline" }).children(
      messages.text("whyNpm"),
    ),
  );

/** @stability experimental */
export const Intro = <Msg>(html: Html.H<Msg>): ReturnType<Html.H<Msg>["header"]["attr"]> =>
  PageHeader(html, {
    title: [messages.text("whyTitle")],
    children: [example(html), actions(html)],
  });
