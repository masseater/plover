import { UiSchema } from "@effect/ui";
import { Schema } from "effect";

/** @stability experimental */
export const TodoMessage = UiSchema.TaggedEnum({
  ClickedAdd: {},
  AddedTodo: { title: Schema.String },
  ClickedBump: {},
  ClickedRefresh: {},
  DoubledChanged: { doubled: Schema.Finite },
});
