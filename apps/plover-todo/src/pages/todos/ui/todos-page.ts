import { Html } from "@effect/ui/html";
import { shown, shownList } from "@masseater.dev/plover";
import { subscribe } from "@masseater.dev/plover/atom";
import { Array as Arr, Option, Schema, pipe } from "effect";

import { BumpCount, INITIAL_COUNT, doubled } from "#/entities/count/index.ts";
import { AddTodo, ListTodos, RefreshTodos, TodoMessage } from "#/entities/todo/index.ts";
import { TodoRoute } from "#/shared/config/index.ts";

const ABOUT = "plover-todo prerendered at build time";

const BROKEN = new Error("the Broken page fails on purpose");

/** @stability experimental */
export const TodosPage = Html.component({
  name: "TodosPage",
  props: Schema.Struct({ route: TodoRoute }),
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
    const about = html.main.children(html.h1.attr("id", "about").children(ABOUT));
    const todos = shownList(html.queries.todos, {
      loading: () => [html.li.attr("role", "status").children("Loading")],
      failed: () => [html.li.attr("role", "alert").children("failed")],
      empty: () => [html.li.children("No todos yet")],
      ready: (found) =>
        pipe(
          found,
          Arr.map((todo) => html.li.children(todo)),
        ),
    });
    const missing = html.main.children(html.h1.attr("id", "missing").children("Not found"));
    const added = pipe(model.added, Arr.join(","));
    const list = html.main.children(
      html.h1.children("Todos"),
      html.ul.attr("id", "todos").children(todos),
      html.p.attr("id", "added").children(added),
      html.p.attr("id", "doubled").children(String(model.doubled)),
      html.button
        .attr("id", "refresh")
        .on("click", TodoMessage.ClickedRefresh())
        .children("Refresh"),
      html.button.attr("id", "bump").on("click", TodoMessage.ClickedBump()).children("Bump"),
      html.button.attr("id", "add").on("click", TodoMessage.ClickedAdd()).children("Add"),
    );
    return TodoRoute.match(html.props.route, {
      About: () => about,
      Broken: () => Option.getOrThrowWith(Option.none<typeof about>(), () => BROKEN),
      Home: () => list,
      NotFound: () => missing,
      Unknown: () => missing,
    });
  },
});
