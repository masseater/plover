import { Schema } from "effect";

/**
 * @hime5 plover.listing.listing
 * @internal
 */
export const Listing = Schema.Struct({
  paths: Schema.Array(Schema.String),
  page: Schema.Record(Schema.String, Schema.String),
  published: Schema.Boolean,
  guarded: Schema.Boolean,
  graph: Schema.Unknown,
  ledger: Schema.Struct({
    routes: Schema.Array(Schema.String),
    retired: Schema.Array(Schema.String),
  }),
});
