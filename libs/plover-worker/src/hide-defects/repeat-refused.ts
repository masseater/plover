import { Schema } from "effect";

const taggedError = Schema.TaggedError;

/** @internal */
export class RepeatRefused extends taggedError<RepeatRefused, { readonly brand: unique symbol }>()(
  "RepeatRefused",
  { reason: Schema.Literals(["mismatch", "unmarked", "unrepeatable"]) },
  { identifier: "RepeatRefused" },
) {}
