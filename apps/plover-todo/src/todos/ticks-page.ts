import { formatNumber, shown } from "@masseater.dev/plover";
import { Heading, Main } from "@masseater.dev/plover/ui";
import { Schema } from "effect";
import { Html } from "effect/ui/html";

import { FailureMessage, Ticks } from "#/failures/index.ts";
import { messages } from "#/messages.ts";

/** @stability experimental */
export const TicksPage = Html.component({
  name: "TicksPage",
  model: Schema.Struct({}),
  message: FailureMessage,
  queries: { ticks: { query: Ticks, args: () => ({}) } },
}).make({
  init: () => ({}),
  update: (step) => step.model,
  view: (html) => {
    const ticks = shown(html, html.queries.ticks, (value) =>
      html.p.attr("id", "ticks").children(formatNumber(value)),
    );
    return Main(html).children(Heading(html, { level: 1 }).children(messages.text("ticks")), ticks);
  },
});
