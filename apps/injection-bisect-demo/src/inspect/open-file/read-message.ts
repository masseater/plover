import { Schema } from "effect";

import { ReadDocumentSchema } from "#/inspect/inspection/index.ts";

/** @hime5 injection-bisect-demo.read-message.read-ask */
export const ReadAskSchema = Schema.Struct({ name: Schema.String, bytes: Schema.Uint8Array });

export type ReadAsk = typeof ReadAskSchema.Type;

/** @hime5 injection-bisect-demo.read-message.read-reply */
export const ReadReplySchema = Schema.Union([
  Schema.Struct({ read: Schema.Literal(true), document: ReadDocumentSchema }),
  Schema.Struct({ read: Schema.Literal(false), reason: Schema.String }),
]);

export type ReadReply = typeof ReadReplySchema.Type;
