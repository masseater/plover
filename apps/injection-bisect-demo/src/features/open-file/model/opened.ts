import { UiSchema } from "@effect/ui";
import { Schema } from "effect";

import { UnreadableSchema } from "#/entities/inspection/index.ts";

/** @stability experimental */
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
