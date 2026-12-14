import { Schema } from "effect";

const taggedError = Schema.TaggedError;

/** @internal */
export class PloverServerRejected extends taggedError<
  PloverServerRejected,
  { readonly brand: unique symbol }
>()("PloverServerRejected", { message: Schema.String }, { identifier: "PloverServerRejected" }) {}
