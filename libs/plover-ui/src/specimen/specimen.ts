import { verbatim } from "@r_masseater/plover-model/i18n";
import { Array as Arr, Record as Rec, pipe } from "effect";
import { Html } from "effect/ui/html";

import { Section, Stack } from "#/layout/index.ts";
import { Heading } from "#/text/index.ts";

import { DRAWINGS } from "./drawings.ts";
import { PartMessage, PartState, initial } from "./part-state.ts";

/**
 * @hime5 plover.specimen
 * @stability experimental
 */
export const Specimen = Html.component({
  name: "Specimen",
  model: PartState,
  message: PartMessage,
}).make({
  init: initial,
  update: {
    Changed: (step, { patch }) => ({ ...step.model, ...patch }),
  },
  view: (html, state) =>
    Stack(html.div, { gap: "lg" }).children(
      pipe(
        Rec.toEntries(DRAWINGS),
        Arr.map(([name, draw]) =>
          Section(html.section, {})
            .key(name)
            .attr("id", name)
            .children(Heading(html, { level: 2 }).children(verbatim(name)), draw(html, state)),
        ),
      ),
    ),
});
