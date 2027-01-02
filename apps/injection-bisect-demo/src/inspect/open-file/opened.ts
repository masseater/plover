import { Schema } from "effect";
import { UiSchema } from "effect/ui";

import { UnreadableSchema } from "#/inspect/inspection/index.ts";

/**
 * @hime5 injection-bisect-demo.opened.opened
 * @stability experimental
 */
export const Opened = UiSchema.TaggedEnum({
  Read: {
    name: Schema.String,
    text: Schema.String,
    format: Schema.String,
    unreadable: Schema.Array(UnreadableSchema),
  },
  Failed: { name: Schema.String, reason: Schema.String },
});

/** @stability experimental */
export type OpenedState = typeof Opened.Type;
