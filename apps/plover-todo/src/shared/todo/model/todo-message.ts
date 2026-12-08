import { Schema } from "effect";
import { UiSchema } from "effect/ui";

/** @stability experimental */
export const TodoMessage = UiSchema.TaggedEnum({
  ClickedAdd: {},
  AddedTodo: { title: Schema.String },
  ClickedBump: {},
  ClickedRefresh: {},
  DoubledChanged: { doubled: Schema.Finite },
});
