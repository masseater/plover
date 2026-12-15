import { Confirmation } from "@masseater.dev/plover";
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
  ConfirmedRemove: { confirmation: Confirmation },
  CancelledRemove: {},
  RemovedTodo: { title: Schema.String },
  ClickedClear: {},
  UndidClear: {},
  CommittedClear: { confirmation: Confirmation },
  ClearedTodos: {},
  ClickedBump: {},
  ClickedRefresh: {},
  DoubledChanged: { doubled: Schema.Finite },
});
