import { asc, eq, inArray } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { Array as Arr, Effect, Number as Num, Schema, pipe } from "effect";

import type { Batched, D1Drizzle } from "./connection.ts";
import { ploverOutbox } from "./plover.table.ts";

/** @hime5 plover.drizzle-d1.nothing */
const NOTHING = 0;

/** @hime5 plover.drizzle-d1.drain-size */
const DRAIN_SIZE = 100;

/** @hime5 plover.drizzle-d1.rows-per-insert */
const ROWS_PER_INSERT = 50;

/** @hime5 plover.drizzle-d1.send-bytes */
const SEND_BYTES = 128_000;

/** @hime5 plover.drizzle-d1.message-overhead-bytes */
const MESSAGE_OVERHEAD_BYTES = 100;

/** @hime5 plover.drizzle-d1.at-least-one */
const AT_LEAST_ONE = 1;

/** @stability experimental */
export type OutboxQueue<Message> = Readonly<{
  sendBatch: (messages: readonly Readonly<{ body: Message }>[]) => Promise<unknown>;
}>;

/** @stability experimental */
export interface D1Outbox<Message> {
  readonly put: (
    messages: Arr.NonEmptyReadonlyArray<Message>,
  ) => Effect.Effect<Arr.NonEmptyReadonlyArray<Batched>, Schema.SchemaError>;
  readonly drain: (queue: OutboxQueue<Message>) => Effect.Effect<number, EffectDrizzleQueryError>;
}

/** @hime5 plover.drizzle-d1.all-at-once */
const ALL_AT_ONCE = { concurrency: "unbounded" } as const;

type Row = typeof ploverOutbox.$inferSelect;

const bytesOf = ({ body }: Row): number =>
  new TextEncoder().encode(body).byteLength + MESSAGE_OVERHEAD_BYTES;

const sendable = (
  rows: Arr.NonEmptyReadonlyArray<Row>,
): readonly [readonly Row[], readonly Row[]] => {
  const fitting = pipe(
    rows,
    Arr.map(bytesOf),
    Arr.scan(NOTHING, Num.sum),
    Arr.takeWhile((total) => total <= SEND_BYTES),
  );
  return Arr.splitAt(rows, Math.max(fitting.length - AT_LEAST_ONE, AT_LEAST_ONE));
};

const sentAndDeleted =
  <Message>(
    drizzle: D1Drizzle,
    decode: (body: string) => Effect.Effect<Message, Schema.SchemaError>,
    queue: OutboxQueue<Message>,
  ) =>
  (rows: readonly Row[]): Effect.Effect<void, EffectDrizzleQueryError> =>
    Effect.gen(function* sent() {
      const decoded = pipe(
        rows,
        Arr.map((row) => decode(row.body).pipe(Effect.map((body) => ({ body })))),
      );
      const messages = yield* Effect.all(decoded, ALL_AT_ONCE).pipe(Effect.orDie);
      yield* Effect.promise(() => queue.sendBatch(messages));
      const ids = pipe(
        rows,
        Arr.map((row) => row.id),
      );
      yield* drizzle.db.delete(ploverOutbox).where(inArray(ploverOutbox.id, ids));
    });

const drained =
  <Message>(
    drizzle: D1Drizzle,
    topic: string,
    decode: (body: string) => Effect.Effect<Message, Schema.SchemaError>,
  ) =>
  (queue: OutboxQueue<Message>): Effect.Effect<number, EffectDrizzleQueryError> =>
    Effect.gen(function* drain() {
      const rows = yield* drizzle.db
        .select()
        .from(ploverOutbox)
        .where(eq(ploverOutbox.topic, topic))
        .orderBy(asc(ploverOutbox.id))
        .limit(DRAIN_SIZE);
      const batches = Arr.chop(rows, sendable);
      yield* Effect.forEach(batches, sentAndDeleted(drizzle, decode, queue), {
        concurrency: 1,
        discard: true,
      });
      return rows.length;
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
      Arr.map((message) => encode(message)),
    );
    return Effect.all(encoded, ALL_AT_ONCE).pipe(
      Effect.map((bodies) =>
        pipe(
          bodies,
          Arr.map((body) => ({ topic, body })),
          Arr.chunksOf(ROWS_PER_INSERT),
          Arr.map((rows) => drizzle.db.insert(ploverOutbox).values([...rows])),
        ),
      ),
    );
  };
  return { put, drain: drained(drizzle, topic, Schema.decodeEffect(json)) };
};
