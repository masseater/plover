import { Schema } from "effect";

/** @hime5 injection-bisect-demo.read-message.read-ask */
export const ReadAskSchema = Schema.Struct({ name: Schema.String, bytes: Schema.Uint8Array });

export type ReadAsk = typeof ReadAskSchema.Type;

/** @hime5 injection-bisect-demo.read-message.unreadable */
const Unreadable = Schema.Struct({ name: Schema.String, reason: Schema.String });

/** @hime5 injection-bisect-demo.read-message.unreadables */
const Unreadables = Schema.Array(Unreadable);

/** @hime5 injection-bisect-demo.read-message.read-document */
const ReadDocument = Schema.Struct({
  text: Schema.String,
  format: Schema.String,
  unreadable: Unreadables,
});

/** @hime5 injection-bisect-demo.read-message.read-reply */
export const ReadReplySchema = Schema.Union([
  Schema.Struct({ read: Schema.Literal(true), document: ReadDocument }),
  Schema.Struct({ read: Schema.Literal(false), reason: Schema.String }),
]);

export type ReadReply = typeof ReadReplySchema.Type;
