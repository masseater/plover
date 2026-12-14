import { RouteLink } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import { verbatim } from "@masseater.dev/plover";
import type { Html } from "effect/ui/html";

import { AppRoute, TITLE, messages } from "#/config/index.ts";
import type { InspectMsg, InspectState } from "#/inspect/inspect-model.ts";

import { InspectForm } from "./inspect-form.ts";
import { RunView } from "./run-view.ts";

const header = (html: Html.H<InspectMsg>): HtmlElement<InspectMsg, "header"> =>
  html.header
    .class("flex flex-wrap items-baseline justify-between gap-4")
    .children(
      html.h1
        .class("font-mono text-2xl font-bold")
        .attr("translate", "no")
        .children(verbatim(TITLE)),
      RouteLink({ html, routes: AppRoute, route: AppRoute.Why() })
        .class("text-primary text-sm underline-offset-4 hover:underline")
        .children(messages.text("why")),
    );

/** @stability experimental */
export const InspectView = (
  html: Html.H<InspectMsg>,
  model: InspectState,
): HtmlElement<InspectMsg, "main"> =>
  html.main
    .class("vt-match mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-10 md:px-8")
    .children(
      header(html),
      html.div
        .class("grid items-start gap-8 lg:grid-cols-2")
        .children(InspectForm({ html, model }), RunView({ html, run: model.run })),
    );
