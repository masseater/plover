import { Schema } from "effect";
import { UiSchema } from "effect/ui";

/** @hime5 plover.query-list.texts */
const Texts = Schema.Record(Schema.String, Schema.String);

/**
 * @hime5 plover.query-list.list-model
 * @internal
 */
export const ListModel = Schema.Struct({
  edits: Texts,
  submitted: Schema.Boolean,
  hidden: Schema.Array(Schema.String),
});

/**
 * @hime5 plover.query-list.list-message
 * @internal
 */
export const ListMessage = UiSchema.TaggedEnum({
  Edited: { name: Schema.String, text: Schema.String },
  Applied: { texts: Texts },
  Cleared: {},
  Sorted: { column: Schema.String },
  Showed: { column: Schema.String, shown: Schema.Boolean },
  AskedMore: {},
});

/**
 * @hime5 plover.query-list.list-events
 * @internal
 */
export const ListEvents = UiSchema.TaggedEnum({ More: {} });
