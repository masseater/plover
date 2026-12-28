import { verbatim } from "@r_masseater/plover";
import { Specimen } from "@r_masseater/plover/specimen";
import { Button, Heading, Layers, Main, Marquee } from "@r_masseater/plover/ui";
import { Redacted, Schema } from "effect";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";

import { messages } from "#/messages.ts";

import { ClearEverything, PartMessage, clearing } from "./clear-everything.ts";
import { KeyAndFile, LongTopBar } from "./narrow-parts.ts";

/** @hime5 plover-todo.parts.moving */
const MOVING = "A lane that moves under the button";

/** @hime5 plover-todo.parts.page */
const DrawnParts = Html.component({
  name: "PartsPage",
  model: Schema.Struct({ said: Schema.String, apiKey: Schema.Redacted(Schema.String) }),
  message: PartMessage,
}).make({
  init: () => ({ said: "", apiKey: Redacted.make("") }),
  update: {
    AskedClear: (step) => step.run(ClearEverything.make({})),
    Answered: (step, { said }) => step.evolve({ said }),
    TypedKey: (step, { apiKey }) => step.evolve({ apiKey }),
  },
  view: (html, { said, apiKey }) => {
    const clear = Button(html, { onPress: PartMessage.AskedClear() })
      .attr("id", "clear")
      .children(verbatim("Clear everything"));
    const moving = Marquee(html.div)
      .attr("aria-hidden", "true")
      .children(html.span.children(verbatim(MOVING)), html.span.children(verbatim(MOVING)));
    const title = messages.text("parts");
    const main = Main(html).children(
      Heading(html, { level: 1 }).children(title),
      KeyAndFile(html, apiKey),
      Specimen(html, {}),
      Layers(html.div).children(moving, html.div.children(clear)),
      html.output.attr("id", "said").children(verbatim(said)),
    );
    return html.div.children(LongTopBar(html), main);
  },
});

/** @internal */
export const PartsPage = Component.provide(DrawnParts, clearing);
