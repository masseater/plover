import { formatNumber, shown } from "@r_masseater/plover";
import { Heading, Main } from "@r_masseater/plover/ui";
import { Schema } from "effect";
import { Html } from "effect/ui/html";

import { FailureMessage, Slow } from "#/failures/index.ts";
import { messages } from "#/messages.ts";

/** @stability experimental */
export const SlowPage = Html.component({
  name: "SlowPage",
  model: Schema.Struct({}),
  message: FailureMessage,
  queries: { runs: { query: Slow, args: () => ({}) } },
}).make({
  init: () => ({}),
  update: (step) => step.model,
  view: (html) =>
    Main(html).children(
      Heading(html, { level: 1 }).children(messages.text("slow")),
      shown(html, html.queries.runs, (value) =>
        html.p.attr("id", "runs").children(formatNumber(value)),
      ),
    ),
});
