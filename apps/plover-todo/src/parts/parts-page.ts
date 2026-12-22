import { verbatim } from "@r_masseater/plover";
import { Button, Heading, Main, Section, Stack } from "@r_masseater/plover/ui";
import { Array as Arr, Record as Rec, Schema, pipe } from "effect";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";

import { messages } from "#/messages.ts";

import { ClearEverything, clearing } from "./clear-everything.ts";
import { DRAWINGS } from "./drawings.ts";
import { PartMessage, PartState, initial } from "./part-state.ts";

/** @hime5 plover-todo.parts.page */
const DrawnParts = Html.component({
  name: "PartsPage",
  model: Schema.Struct({ said: Schema.String, state: PartState }),
  message: PartMessage,
}).make({
  init: () => ({ said: "", state: initial() }),
  update: {
    Changed: (step, { patch }) => ({ ...step.model, state: { ...step.model.state, ...patch } }),
    AskedClear: (step) => step.run(ClearEverything.make({})),
    Answered: (step, { said }) => step.evolve({ said }),
  },
  view: (html, { said, state }) => {
    const drawn = pipe(
      Rec.toEntries(DRAWINGS),
      Arr.map(([name, draw]) =>
        Section(html.section, {}).attr("id", name).children(draw(html, state)),
      ),
    );
    const clear = Button(html, { onPress: PartMessage.AskedClear() })
      .attr("id", "clear")
      .children(verbatim("Clear everything"));
    return Main(html).children(
      Heading(html, { level: 1 }).children(messages.text("parts")),
      Stack(html.div, { gap: "lg" }).children(drawn),
      html.div.children(clear),
      html.output.attr("id", "said").children(verbatim(said)),
    );
  },
});

/** @internal */
export const PartsPage = Component.provide(DrawnParts, clearing);
