import { Schema } from "effect";

const taggedError = Schema.TaggedError;

/** @hime5 plover.limit-errors.limit-exceeded */
const LimitKinds = Schema.Literals(["rate", "time", "items", "body"]);

/**
 * @internal
 */
export class LimitExceeded extends taggedError<LimitExceeded, { readonly brand: unique symbol }>()(
  "LimitExceeded",
  { kind: LimitKinds, retryAfterSeconds: Schema.optionalKey(Schema.Finite) },
  { identifier: "LimitExceeded" },
) {}
