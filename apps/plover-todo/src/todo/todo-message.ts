import { Schema } from "effect";
import { UiSchema } from "effect/ui";

/**
 * @hime5 plover-todo.todo-message.todo-message
 * @stability experimental
 */
export const TodoMessage = UiSchema.TaggedEnum({
  ClickedAdd: {},
  AddedTodo: { title: Schema.String },
  ClickedBump: {},
  ClickedRefresh: {},
  DoubledChanged: { doubled: Schema.Finite },
});
