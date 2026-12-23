import { asc, eq, inArray } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { Array as Arr, Effect, Schema, pipe } from "effect";

import type { Batched, D1Drizzle } from "./connection.ts";
import { ploverOutbox } from "./plover.table.ts";

/** @hime5 plover.drizzle-d1.nothing */
const NOTHING = 0;

/** @hime5 plover.drizzle-d1.drain-size */
const DRAIN_SIZE = 100;

/** @stability experimental */
export type OutboxQueue<Message> = Readonly<{
  sendBatch: (messages: readonly Readonly<{ body: Message }>[]) => Promise<unknown>;
}>;

/** @stability experimental */
export interface D1Outbox<Message> {
  readonly put: (
    messages: Arr.NonEmptyReadonlyArray<Message>,
  ) => Effect.Effect<Batched, Schema.SchemaError>;
  readonly drain: (queue: OutboxQueue<Message>) => Effect.Effect<number, EffectDrizzleQueryError>;
}

/** @hime5 plover.drizzle-d1.all-at-once */
const ALL_AT_ONCE = { concurrency: "unbounded" } as const;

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
      if (!Arr.isReadonlyArrayNonEmpty(rows)) {
        return NOTHING;
      }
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
      Effect.map((bodies) => {
        const rows = pipe(
          bodies,
          Arr.map((body) => ({ topic, body })),
        );
        return drizzle.db.insert(ploverOutbox).values(rows);
      }),
    );
  };
  return { put, drain: drained(drizzle, topic, Schema.decodeEffect(json)) };
};
