import { shown, verbatim } from "@masseater.dev/plover";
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
      html.h1.children(messages.text("failures")),
      html.p.attr("id", "fragile").children(fragile),
      html.button
        .attr("id", "throw")
        .on("click", FailureMessage.ClickedThrow())
        .children(messages.text("throw")),
      html.button
        .attr("id", "throw-id")
        .on("click", FailureMessage.ClickedThrowId())
        .children(messages.text("throwWithId")),
      html.button
        .attr("id", "die")
        .on("click", FailureMessage.ClickedDie())
        .children(messages.text("die")),
      html.button
        .attr("id", "explode")
        .on("click", FailureMessage.ClickedExplode())
        .children(messages.text("explode")),
      html.button
        .attr("id", "collapse")
        .on("click", FailureMessage.ClickedCollapse())
        .children(messages.text("collapse")),
      html.button
        .attr("id", "ping")
        .on("click", FailureMessage.ClickedPing())
        .children(messages.text("ping")),
      html.button
        .attr("id", "add")
        .on("click", FailureMessage.ClickedAdd())
        .children(messages.text("add")),
    );
  },
});
