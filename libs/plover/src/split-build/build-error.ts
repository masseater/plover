import { Schema } from "effect";

const taggedError = Schema.TaggedError;

/** @internal */
export class BuildError extends taggedError<BuildError, { readonly brand: unique symbol }>()(
  "BuildError",
  { message: Schema.String },
  { identifier: "BuildError" },
) {}
