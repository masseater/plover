import { shownList } from "@r_masseater/plover";
import { Button, CommandForm, ConfirmDialog, UndoNotice } from "@r_masseater/plover/ui";
import { Array as Arr, Option, pipe } from "effect";
import type { AsyncResult } from "effect/reactivity";
import type { Router, View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { messages } from "#/messages.ts";
import { AddTodo, ClearTodos, TodoMessage } from "#/todo/index.ts";

export type Message = typeof TodoMessage.Type;

/**
 * @hime5 plover-todo.todo-list.editing
 * @stability experimental
 */
export type Editing = Readonly<{
  removing: Option.Option<string>;
  clearing: boolean;
}>;

/** @stability experimental */
export const AddForm = (
  html: Html.H<Message>,
): View.Content<Message, Router.Router | Router.Retry> =>
  CommandForm(html, {
    command: AddTodo,
    fields: { title: { label: messages.text("title") } },
    submit: messages.text("addTodo"),
    onSubmit: ({ title }) => TodoMessage.SubmittedTitle({ title }),
  });

const itemOf = (html: Html.H<Message>, todo: string): View.Content<Message> =>
  html.li.children(
    html.span.attr("translate", "no").children(todo),
    Button(html, {
      variant: "ghost",
      size: "sm",
      onPress: TodoMessage.ClickedRemove({ title: todo }),
    }).children(messages.text("remove")),
  );

/** @stability experimental */
export const TodoList = (
  html: Html.H<Message>,
  todos: AsyncResult.AsyncResult<readonly string[], unknown>,
  editing: Editing,
): readonly View.Content<Message, Router.Router | Router.Retry>[] => [
  shownList(html, todos, {
    empty: messages.text("noTodos"),
    ready: (found) =>
      html.ul.attr("id", "todos").children(
        pipe(
          found,
          Arr.map((todo) => itemOf(html, todo)),
        ),
      ),
  }),
  Button(html, { variant: "outline", onPress: TodoMessage.ClickedClear() })
    .attr("id", "clear")
    .children(messages.text("clear")),
  ConfirmDialog(html, {
    open: Option.isSome(editing.removing),
    title: messages.text("removeTitle"),
    description: messages.text("removeDescription"),
    confirm: messages.text("remove"),
    onConfirm: (confirmation) => TodoMessage.ConfirmedRemove({ confirmation }),
    onCancel: TodoMessage.CancelledRemove(),
  }),
  UndoNotice(html, {
    props: {
      open: editing.clearing,
      busy: html.isRunning(ClearTodos),
      label: messages.text("cleared"),
    },
    onEmit: {
      Undone: () => TodoMessage.UndidClear(),
      Committed: ({ confirmation }) => TodoMessage.CommittedClear({ confirmation }),
    },
  }),
];
