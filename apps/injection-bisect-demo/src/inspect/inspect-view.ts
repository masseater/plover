import { verbatim } from "@masseater.dev/plover";
import { Cluster, Grid, Heading, Link, Page, Text, Tone } from "@masseater.dev/plover/ui";
import type { HtmlElement } from "@masseater.dev/plover/ui";
import type { Html } from "effect/ui/html";

import { AppRoute, TITLE, messages } from "#/config/index.ts";
import type { InspectMsg, InspectState } from "#/inspect/inspect-model.ts";

import { InspectForm } from "./inspect-form.ts";
import { RunView } from "./run-view.ts";

const header = (html: Html.H<InspectMsg>): HtmlElement<InspectMsg, "header"> => {
  const title = Text(html.span, { mono: true }).attr("translate", "no").children(verbatim(TITLE));
  const why = Link(html, { href: AppRoute.print(AppRoute.Why()), tone: Tone.primary, quiet: true });
  return Cluster(html.header, { justify: "between", align: "baseline", gap: "md" }).children(
    Heading(html, { level: 1 }).children(title),
    Text(why, { size: "sm" }).children(messages.text("why")),
  );
};

/** @stability experimental */
export const InspectView = (
  html: Html.H<InspectMsg>,
  model: InspectState,
): HtmlElement<InspectMsg, "main"> =>
  Page(html.main, { width: "xl", gap: "xl", padding: "lg" }).children(
    header(html),
    Grid(html.div, { columns: 2, gap: "xl" }).children(
      InspectForm({ html, model }),
      RunView({ html, run: model.run }),
    ),
  );
