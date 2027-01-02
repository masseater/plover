import { Schema } from "effect";

/**
 * @hime5 dorvelin.describe-choices.one-or-many
 * @internal
 */
export const OneOrMany = Schema.Union([Schema.String, Schema.Array(Schema.String)]);
