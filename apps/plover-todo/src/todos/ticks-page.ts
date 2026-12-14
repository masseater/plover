import { shown } from "@masseater.dev/plover";
import { Schema } from "effect";
import { Html } from "effect/ui/html";

import { FailureMessage, Ticks } from "#/failures/index.ts";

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
      loading: () => "loading",
      failed: () => "failed",
      ready: String,
    });
    return html.main.children(
      html.h1.children("Ticks"),
      html.p.attr("id", "ticks").children(ticks),
    );
  },
});
