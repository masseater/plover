import { shownList } from "@r_masseater/plover";
import type { verbatim } from "@r_masseater/plover";
import {
  Button,
  CommandForm,
  ConfirmDialog,
  Field,
  Input,
  UndoNotice,
} from "@r_masseater/plover/ui";
import { Array as Arr, Option, pipe } from "effect";
import type { AsyncResult } from "effect/reactivity";
import type { Router, View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { messages } from "#/messages.ts";
import { AddTodo, ClearTodos, TodoMessage } from "#/todo/index.ts";

type LocalizedText = ReturnType<typeof verbatim>;

export type Message = typeof TodoMessage.Type;

/**
 * @hime5 plover-todo.todo-list.editing
 * @stability experimental
 */
export type Editing = Readonly<{
  draft: string;
  invalid: boolean;
  removing: Option.Option<string>;
  clearing: boolean;
}>;

const errorOf = (invalid: boolean): Option.Option<LocalizedText> =>
  Option.liftPredicate(messages.text("titleRequired"), () => invalid);

/** @stability experimental */
export const AddForm = (
  html: Html.H<Message>,
  editing: Editing,
): View.Content<Message, Router.Router | Router.Retry> =>
  CommandForm(html, {
    command: AddTodo,
    submit: messages.text("addTodo"),
    dirty: editing.draft !== "",
    key: "todo.title",
    onSubmit: ({ title }) => TodoMessage.SubmittedTitle({ title: title ?? "" }),
    children: [
      Field(html, {
        label: messages.text("title"),
        description: Option.none(),
        error: errorOf(editing.invalid),
        control: (control) =>
          Input(html, {
            label: control,
            autocomplete: "off",
            name: "title",
            value: editing.draft,
            onUpdate: (title) => TodoMessage.EditedTitle({ title }),
          }),
      }),
    ],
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
