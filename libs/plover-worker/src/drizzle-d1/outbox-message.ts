import { Array as Arr, Effect, Number as Num, Schema, pipe } from "effect";
import { randomHexUnsafe } from "effect/crypto/SecureRandom";

import type { ploverOutbox } from "./plover.table.ts";

/** @internal */
export type Delivered<Message> = Readonly<{ id: string; message: Message }>;

/** @stability experimental */
export const outboxMessage = <const Message extends Schema.Top>(
  message: Message,
): Schema.Struct<Readonly<{ id: typeof Schema.String; message: Message }>> =>
  Schema.Struct({ id: Schema.String, message });

const taggedError = Schema.TaggedError;

/** @stability experimental */
export class OutboxMessageTooLarge extends taggedError<
  OutboxMessageTooLarge,
  { readonly brand: unique symbol }
>()(
  "OutboxMessageTooLarge",
  { topic: Schema.String, bytes: Schema.Finite, most: Schema.Finite },
  { identifier: "OutboxMessageTooLarge" },
) {}

/** @hime5 plover.drizzle-d1.outbox-message.queue-bytes */
const QUEUE_BYTES = 128_000;

/** @hime5 plover.drizzle-d1.outbox-message.around-bytes */
const AROUND_BYTES = 200;

const sentBytes = (body: string): number =>
  new TextEncoder().encode(body).byteLength + AROUND_BYTES;

/** @internal */
export const sized =
  (topic: string) =>
  (body: string): Effect.Effect<string, OutboxMessageTooLarge> => {
    const bytes = sentBytes(body);
    if (bytes > QUEUE_BYTES) {
      return Effect.fail(OutboxMessageTooLarge.make({ topic, bytes, most: QUEUE_BYTES }));
    }
    return Effect.succeed(body);
  };

/** @hime5 plover.drizzle-d1.outbox-message.id-bytes */
const ID_BYTES = 16;

/** @internal */
export const waiting =
  (topic: string) =>
  (body: string): typeof ploverOutbox.$inferInsert => ({
    topic,
    body,
    messageId: randomHexUnsafe(ID_BYTES),
  });

/** @internal */
export type Row = typeof ploverOutbox.$inferSelect;

/** @internal */
export type Ready<Message> = Readonly<{ row: Row; body: Delivered<Message> }>;

/** @internal */
export const readyOf =
  <Message>(decode: (body: string) => Effect.Effect<Message, Schema.SchemaError>) =>
  (row: Row): Effect.Effect<Ready<Message>, Schema.SchemaError | OutboxMessageTooLarge> => {
    const id = row.messageId ?? `${row.topic}/${row.id}`;
    return sized(row.topic)(row.body).pipe(
      Effect.flatMap(decode),
      Effect.map((message) => ({ row, body: { id, message } })),
    );
  };

/** @hime5 plover.drizzle-d1.outbox-message.nothing */
const NOTHING = 0;

/** @hime5 plover.drizzle-d1.outbox-message.none-sent */
const NONE_SENT = 1;

/** @internal */
export const batchesOf = <Message>(
  ready: readonly Ready<Message>[],
): readonly Arr.NonEmptyReadonlyArray<Ready<Message>>[] =>
  Arr.chop(ready, (left) => {
    const fitting = pipe(
      left,
      Arr.map(({ row }) => sentBytes(row.body)),
      Arr.scan(NOTHING, Num.sum),
      Arr.takeWhile((total) => total <= QUEUE_BYTES),
    );
    return Arr.splitAtNonEmpty(left, fitting.length - NONE_SENT);
  });
