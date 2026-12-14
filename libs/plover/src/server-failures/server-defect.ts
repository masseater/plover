import { Schema } from "effect";

const taggedError = Schema.TaggedError;

/** @internal */
export class PloverServerDefect extends taggedError<
  PloverServerDefect,
  { readonly brand: unique symbol }
>()("PloverServerDefect", { message: Schema.String }, { identifier: "PloverServerDefect" }) {}
