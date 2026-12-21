import { Schema } from "effect";

const taggedError = Schema.TaggedError;

/** @internal */
export class PloverTransportFailure extends taggedError<
  PloverTransportFailure,
  { readonly brand: unique symbol }
>()(
  "PloverTransportFailure",
  { message: Schema.String, cause: Schema.Defect() },
  { identifier: "PloverTransportFailure" },
) {}
