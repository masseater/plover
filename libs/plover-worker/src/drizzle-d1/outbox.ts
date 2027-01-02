import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { Array as Arr, Clock, Effect, Number as Num, Schema, pipe } from "effect";
import { randomHexUnsafe } from "effect/crypto/SecureRandom";

import type { Batched, D1Drizzle } from "./connection.ts";
import { claimed, deleted, released, setAside } from "./outbox-claim.ts";
import type { Claim } from "./outbox-claim.ts";
import { batchesOf, readyOf, sized, waiting } from "./outbox-message.ts";
import type { Delivered, OutboxMessageTooLarge, Ready } from "./outbox-message.ts";
import { ploverOutbox } from "./plover.table.ts";

/** @hime5 plover.drizzle-d1.rows-per-insert */
const ROWS_PER_INSERT = 20;

/** @hime5 plover.drizzle-d1.token-bytes */
const TOKEN_BYTES = 16;

/** @stability experimental */
export type OutboxQueue<Message> = Readonly<{
  sendBatch: (messages: readonly Readonly<{ body: Delivered<Message> }>[]) => Promise<unknown>;
}>;

/** @stability experimental */
export interface D1Outbox<Message> {
  readonly put: (
    messages: Arr.NonEmptyReadonlyArray<Message>,
  ) => Effect.Effect<
    Arr.NonEmptyReadonlyArray<Batched>,
    Schema.SchemaError | OutboxMessageTooLarge
  >;
  readonly drain: (queue: OutboxQueue<Message>) => Effect.Effect<number, EffectDrizzleQueryError>;
}

/** @hime5 plover.drizzle-d1.all-at-once */
const ALL_AT_ONCE = { concurrency: "unbounded" } as const;

const sentAndDeleted =
  <Message>(claim: Claim, queue: OutboxQueue<Message>) =>
  (
    batch: Arr.NonEmptyReadonlyArray<Ready<Message>>,
  ): Effect.Effect<void, EffectDrizzleQueryError> => {
    const messages = pipe(
      batch,
      Arr.map(({ body }) => ({ body })),
    );
    const { row: first } = Arr.headNonEmpty(batch);
    const { row: last } = Arr.lastNonEmpty(batch);
    return Effect.promise(() => queue.sendBatch(messages)).pipe(
      Effect.onError(() => released(claim)),
      Effect.andThen(deleted(claim, first, last)),
    );
  };

const drained = <Message>(
  drizzle: D1Drizzle,
  topic: string,
  decode: (body: string) => Effect.Effect<Message, Schema.SchemaError>,
): ((queue: OutboxQueue<Message>) => Effect.Effect<number, EffectDrizzleQueryError>) =>
  Effect.fnUntraced(function* drain(
    queue: OutboxQueue<Message>,
  ): Effect.fn.Return<number, EffectDrizzleQueryError> {
    const now = yield* Clock.currentTimeMillis;
    const claim = { drizzle, topic, token: randomHexUnsafe(TOKEN_BYTES), now };
    const rows = yield* claimed(claim);
    const [ready, unsendable] = yield* Effect.partition(
      Arr.sortWith(rows, (row) => row.id, Num.Order),
      (row) => readyOf(decode)(row).pipe(Effect.mapError(() => row)),
      ALL_AT_ONCE,
    );
    yield* setAside(claim)(unsendable);
    yield* Effect.forEach(batchesOf(ready), sentAndDeleted(claim, queue), {
      concurrency: 1,
      discard: true,
    });
    return ready.length;
  });

/**
 * @stability experimental
 */
export const d1Outbox = <Message, Encoded>(
  drizzle: D1Drizzle,
  topic: string,
  schema: Schema.Codec<Message, Encoded>,
): D1Outbox<Message> => {
  const json = Schema.fromJsonString(schema);
  const encode = Schema.encodeEffect(json);
  const put: D1Outbox<Message>["put"] = (messages) => {
    const encoded = pipe(
      messages,
      Arr.map((message) => encode(message).pipe(Effect.flatMap(sized(topic)))),
    );
    return Effect.all(encoded, ALL_AT_ONCE).pipe(
      Effect.map((bodies) =>
        pipe(
          bodies,
          Arr.map(waiting(topic)),
          Arr.chunksOf(ROWS_PER_INSERT),
          Arr.map((rows) => drizzle.db.insert(ploverOutbox).values([...rows])),
        ),
      ),
    );
  };
  return { put, drain: drained(drizzle, topic, Schema.decodeEffect(json)) };
};
