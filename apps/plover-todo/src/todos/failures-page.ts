import { shown, verbatim } from "@masseater.dev/plover";
import { Button, Heading } from "@masseater.dev/plover/ui";
import { Schema } from "effect";
import { Command } from "effect/ui";
import { Html } from "effect/ui/html";

import {
  Collapse,
  DieInBrowser,
  Explode,
  FailureMessage,
  Fragile,
  Ping,
  ThrowTypeError,
  ThrowWithId,
} from "#/failures/index.ts";
import { messages } from "#/messages.ts";
import { AddTodo } from "#/todo/index.ts";

/** @stability experimental */
export const FailuresPage = Html.component({
  name: "FailuresPage",
  model: Schema.Struct({}),
  message: FailureMessage,
  queries: { fragile: { query: Fragile, args: () => ({}) } },
}).make({
  init: () => ({}),
  update: {
    ClickedThrow: (step) => step.run(ThrowTypeError.make({})),
    ClickedThrowId: (step) => step.run(ThrowWithId.make({})),
    ClickedDie: (step) => step.run(DieInBrowser.make({})),
    ClickedExplode: (step) => step.run(Explode.make({})),
    ClickedCollapse: (step) => step.run(Collapse.make({})),
    ClickedPing: (step) => step.run(Ping.make({})),
    ClickedAdd: (step) => step.run(AddTodo.make({ title: "rejected" }).pipe(Command.asNoop)),
    Answered: (step) => step.model,
  },
  view: (html) => {
    const fragile = shown(html.queries.fragile, {
      loading: () => messages.text("loading"),
      failed: () => messages.text("loadFailed"),
      ready: verbatim,
    });
    return html.main.children(
      Heading(html, { level: 1 }).children(messages.text("failures")),
      html.p.attr("id", "fragile").children(fragile),
      Button(html, { onPress: FailureMessage.ClickedThrow() })
        .attr("id", "throw")
        .children(messages.text("throw")),
      Button(html, { onPress: FailureMessage.ClickedThrowId() })
        .attr("id", "throw-id")
        .children(messages.text("throwWithId")),
      Button(html, { onPress: FailureMessage.ClickedDie() })
        .attr("id", "die")
        .children(messages.text("die")),
      Button(html, { onPress: FailureMessage.ClickedExplode() })
        .attr("id", "explode")
        .children(messages.text("explode")),
      Button(html, { onPress: FailureMessage.ClickedCollapse() })
        .attr("id", "collapse")
        .children(messages.text("collapse")),
      Button(html, { onPress: FailureMessage.ClickedPing() })
        .attr("id", "ping")
        .children(messages.text("ping")),
      Button(html, { onPress: FailureMessage.ClickedAdd() })
        .attr("id", "add")
        .children(messages.text("add")),
    );
  },
});
