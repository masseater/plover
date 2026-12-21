import { Schema } from "effect";

const taggedError = Schema.TaggedError;

/** @internal */
export class PloverProbeDefect extends taggedError<
  PloverProbeDefect,
  { readonly brand: unique symbol }
>()(
  "PloverProbeDefect",
  { message: Schema.String, cause: Schema.Defect() },
  { identifier: "PloverProbeDefect" },
) {}
