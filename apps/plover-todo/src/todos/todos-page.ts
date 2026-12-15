import { formatNumber, settled } from "@masseater.dev/plover";
import { subscribe } from "@masseater.dev/plover/atom";
import { Button, Heading, Link, Main } from "@masseater.dev/plover/ui";
import { Array as Arr, Option, Schema, String as Str, pipe } from "effect";
import { Html } from "effect/ui/html";

import { BumpCount, INITIAL_COUNT, doubled } from "#/count/index.ts";
import { messages } from "#/messages.ts";
import {
  AddTodo,
  ClearTodos,
  ListTodos,
  RefreshTodos,
  RemoveTodo,
  TodoMessage,
} from "#/todo/index.ts";

import { AddForm, TodoList } from "./todo-list.ts";

/** @stability experimental */
export const TodosPage = Html.component({
  name: "TodosPage",
  model: Schema.Struct({
    added: Schema.Array(Schema.String),
    doubled: Schema.Finite,
    draft: Schema.String,
    invalid: Schema.Boolean,
    removing: Schema.Option(Schema.String),
    clearing: Schema.Boolean,
  }),
  message: TodoMessage,
  queries: { todos: { query: ListTodos, args: () => ({}) } },
}).make({
  init: () => ({
    added: [],
    doubled: INITIAL_COUNT,
    draft: "",
    invalid: false,
    removing: Option.none(),
    clearing: false,
  }),
  subscriptions: () => [
    subscribe(doubled, "doubled", (result) =>
      TodoMessage.DoubledChanged({
        doubled: result.pipe(
          settled,
          Option.getOrElse(() => INITIAL_COUNT),
        ),
      }),
    ),
  ],
  update: {
    ClickedAdd: (step) => step.run(AddTodo.make({ title: "second" })),
    AddedTodo: (step, { title }) => step.evolve({ added: (added) => [...added, title] }),
    EditedTitle: (step, { title }) => step.evolve({ draft: title }),
    SubmittedTitle: (step, { title }) =>
      Option.match(Option.liftPredicate(title, Str.isNonEmpty), {
        onNone: () => step.evolve({ invalid: true }),
        onSome: (filled) =>
          step.evolve({ draft: "", invalid: false }).run(AddTodo.make({ title: filled })),
      }),
    ClickedRemove: (step, { title }) => step.evolve({ removing: Option.some(title) }),
    ConfirmedRemove: (step, { confirmation }) =>
      Option.match(step.model.removing, {
        onNone: () => step.model,
        onSome: (title) =>
          step.evolve({ removing: Option.none() }).run(RemoveTodo.make({ title, confirmation })),
      }),
    CancelledRemove: (step) => step.evolve({ removing: Option.none() }),
    RemovedTodo: (step) => step.model,
    ClickedClear: (step) => step.evolve({ clearing: true }),
    UndidClear: (step) => step.evolve({ clearing: false }),
    CommittedClear: (step, { confirmation }) =>
      step.evolve({ clearing: false }).run(ClearTodos.make({ confirmation })),
    ClearedTodos: (step) => step.model,
    ClickedRefresh: (step) => step.run(RefreshTodos.make({})),
    ClickedBump: (step) => step.run(BumpCount.make({})),
    DoubledChanged: (step, { doubled: value }) => step.evolve({ doubled: value }),
  },
  view: (html, model) => {
    const added = pipe(model.added, Arr.join(","));
    return Main(html).children(
      Heading(html, { level: 1 }).children(messages.text("todos")),
      ...TodoList(html, html.queries.todos, model),
      AddForm(html, model),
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
      Link(html, { href: "/about" }).attr("id", "about").children(messages.text("about")),
    );
  },
});
