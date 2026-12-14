import { formatNumber, shown } from "@masseater.dev/plover";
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
    const ticks = shown(html.queries.ticks, {
      loading: () => messages.text("loading"),
      failed: () => messages.text("loadFailed"),
      ready: (value) => formatNumber(value),
    });
    return html.main.children(
      html.h1.children(messages.text("ticks")),
      html.p.attr("id", "ticks").children(ticks),
    );
  },
});
