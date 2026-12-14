import { Schema } from "effect";

const taggedError = Schema.TaggedError;

/** @internal */
export class PloverServerDenied extends taggedError<
  PloverServerDenied,
  { readonly brand: unique symbol }
>()("PloverServerDenied", { message: Schema.String }, { identifier: "PloverServerDenied" }) {}
