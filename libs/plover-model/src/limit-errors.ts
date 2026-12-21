import { Schema } from "effect";

const taggedError = Schema.TaggedError;

/** @hime5 plover.limit-errors.refused-limit-kinds */
const RefusedLimitKinds = Schema.Literals(["rate", "time", "body"]);

/**
 * @hime5 plover.limit-errors.internal-limit-kinds
 * @internal
 */
export const InternalLimitKinds = Schema.Literals(["items", "queries"]);

const LimitKinds = Schema.Union([RefusedLimitKinds, InternalLimitKinds]);

/**
 * @internal
 */
export class LimitExceeded extends taggedError<LimitExceeded, { readonly brand: unique symbol }>()(
  "LimitExceeded",
  { kind: LimitKinds, retryAfterSeconds: Schema.optionalKey(Schema.Finite) },
  { identifier: "LimitExceeded" },
) {}
