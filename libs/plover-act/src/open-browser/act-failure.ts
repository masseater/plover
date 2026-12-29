import { Schema } from "effect";

const taggedError = Schema.TaggedError;

/** @internal */
export class ActFailure extends taggedError<ActFailure, { readonly brand: unique symbol }>()(
  "ActFailure",
  { message: Schema.String },
  { identifier: "ActFailure" },
) {}
