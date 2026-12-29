import { Schema } from "effect";

const taggedError = Schema.TaggedError;

/**
 * @internal
 */
export class LimitExceeded extends taggedError<LimitExceeded, { readonly brand: unique symbol }>()(
  "LimitExceeded",
  {
    kind: Schema.Literals(["rate", "time", "body", "items", "queries"]),
    retryAfterSeconds: Schema.optionalKey(Schema.Finite),
  },
  { identifier: "LimitExceeded" },
) {}

/** @internal */
export const isInternalLimit = ({ kind }: LimitExceeded): boolean =>
  kind === "items" || kind === "queries";
