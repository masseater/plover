import { Html } from "@effect/ui/html";
import { Array as Arr, Schema, pipe } from "effect";
import { AsyncResult } from "effect/reactivity";

import { AddTodo, ListTodos, TodoMessage } from "#/entities/todo/index.ts";
import { TodoRoute } from "#/shared/config/index.ts";

/** @stability experimental */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- Effect UI components are called as (html, options)
export const TodosPage = Html.component({
  name: "TodosPage",
  props: Schema.Struct({ route: TodoRoute }),
  model: Schema.Struct({ added: Schema.Array(Schema.String) }),
  message: TodoMessage,
  queries: { todos: { query: ListTodos, args: () => ({}) } },
}).make({
  init: () => ({ added: [] }),
  update: {
    ClickedAdd: (step) => step.run(AddTodo.make({ title: "second" })),
    AddedTodo: (step, { title }) => step.evolve({ added: (added) => [...added, title] }),
  },
  view: (html, model) => {
    const todos = AsyncResult.match(html.queries.todos, {
      onInitial: () => [],
      onFailure: () => [html.li.children("failed")],
      onSuccess: ({ value }) =>
        pipe(
          value,
          Arr.map((todo) => html.li.children(todo)),
        ),
    });
    const added = pipe(model.added, Arr.join(","));
    return html.main.children(
      html.ul.attr("id", "todos").children(todos),
      html.p.attr("id", "added").children(added),
      html.button.attr("id", "add").on("click", TodoMessage.ClickedAdd()).children("Add"),
    );
  },
});
