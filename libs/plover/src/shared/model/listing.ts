import { Schema } from "effect";

/** @internal */
export const Listing = Schema.Struct({
  paths: Schema.Array(Schema.String),
  page: Schema.Record(Schema.String, Schema.String),
  published: Schema.Boolean,
  guarded: Schema.Boolean,
});
