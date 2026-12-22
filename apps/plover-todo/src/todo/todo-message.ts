import { confirmationSchema } from "@r_masseater/plover";
import { Schema } from "effect";
import { UiSchema } from "effect/ui";

/**
 * @hime5 plover-todo.todo-message.todo-message
 * @stability experimental
 */
export const TodoMessage = UiSchema.TaggedEnum({
  ClickedAdd: {},
  AddedTodo: { title: Schema.String },
  EditedTitle: { title: Schema.String },
  SubmittedTitle: { title: Schema.String },
  ClickedRemove: { title: Schema.String },
  ConfirmedRemove: { confirmation: confirmationSchema() },
  CancelledRemove: {},
  RemovedTodo: { title: Schema.String },
  ClickedClear: {},
  UndidClear: {},
  CommittedClear: { confirmation: confirmationSchema() },
  ClearedTodos: {},
  ClickedBump: {},
  ClickedRefresh: {},
  DoubledChanged: { doubled: Schema.Finite },
});
