import { Schema } from "effect";

const taggedError = Schema.TaggedError;

/** @internal */
export class HostFailed extends taggedError<HostFailed, { readonly brand: unique symbol }>()(
  "HostFailed",
  {},
  { identifier: "HostFailed" },
) {}
