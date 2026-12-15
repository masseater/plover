import { formatNumber, shown, shownList } from "@masseater.dev/plover";
import { subscribe } from "@masseater.dev/plover/atom";
import { Button, Heading } from "@masseater.dev/plover/ui";
import { Array as Arr, Schema, pipe } from "effect";
import { Html } from "effect/ui/html";

import { BumpCount, INITIAL_COUNT, doubled } from "#/count/index.ts";
import { messages } from "#/messages.ts";
import { AddTodo, ListTodos, RefreshTodos, TodoMessage } from "#/todo/index.ts";

/** @stability experimental */
export const TodosPage = Html.component({
  name: "TodosPage",
  model: Schema.Struct({ added: Schema.Array(Schema.String), doubled: Schema.Finite }),
  message: TodoMessage,
  queries: { todos: { query: ListTodos, args: () => ({}) } },
}).make({
  init: () => ({ added: [], doubled: INITIAL_COUNT }),
  subscriptions: () => [
    subscribe(doubled, "doubled", (result) =>
      TodoMessage.DoubledChanged({
        doubled: shown(result, {
          loading: () => INITIAL_COUNT,
          failed: () => INITIAL_COUNT,
          ready: (value) => value,
        }),
      }),
    ),
  ],
  update: {
    ClickedAdd: (step) => step.run(AddTodo.make({ title: "second" })),
    AddedTodo: (step, { title }) => step.evolve({ added: (added) => [...added, title] }),
    ClickedRefresh: (step) => step.run(RefreshTodos.make({})),
    ClickedBump: (step) => step.run(BumpCount.make({})),
    DoubledChanged: (step, { doubled: value }) => step.evolve({ doubled: value }),
  },
  view: (html, model) => {
    const todos = shownList(html.queries.todos, {
      loading: () => [html.li.attr("role", "status").children(messages.text("loading"))],
      failed: () => [html.li.attr("role", "alert").children(messages.text("loadFailed"))],
      empty: () => [html.li.children(messages.text("noTodos"))],
      ready: (found) =>
        pipe(
          found,
          Arr.map((todo) => html.li.attr("translate", "no").children(todo)),
        ),
    });
    const added = pipe(model.added, Arr.join(","));
    return html.main.children(
      Heading(html, { level: 1 }).children(messages.text("todos")),
      html.ul.attr("id", "todos").children(todos),
      html.p.attr("id", "added").attr("translate", "no").children(added),
      html.p.attr("id", "doubled").children(formatNumber(model.doubled)),
      Button(html, { onPress: TodoMessage.ClickedRefresh() })
        .attr("id", "refresh")
        .children(messages.text("refresh")),
      Button(html, { onPress: TodoMessage.ClickedBump() })
        .attr("id", "bump")
        .children(messages.text("bump")),
      Button(html, { onPress: TodoMessage.ClickedAdd() })
        .attr("id", "add")
        .children(messages.text("add")),
    );
  },
});
