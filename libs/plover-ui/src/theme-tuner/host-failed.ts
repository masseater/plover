import { Schema } from "effect";

/** @hime5 plover.theme-tuner.tagged-error */
const taggedError = Schema.TaggedError;

/** @internal */
export class HostFailed extends taggedError<HostFailed, { readonly brand: unique symbol }>()(
  "HostFailed",
  {},
  { identifier: "HostFailed" },
) {}
