import { makeD1 } from "@r_masseater/kelvorin";
import { drizzleD1Layer } from "@r_masseater/tarnivel";
import { eq } from "drizzle-orm";
import {
  Array as Arr,
  Context,
  Effect,
  Exit,
  Layer,
  MutableRef,
  Number as Num,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { TestClock } from "effect/testing";
import { beforeEach, expect, test } from "vite-plus/test";

import { OutboxMessageTooLarge } from "./outbox-message.ts";
import { d1Outbox } from "./outbox.ts";
import type { D1Outbox, OutboxQueue } from "./outbox.ts";
import { ploverOutbox } from "./plover.table.ts";

/** @hime5 plover.outbox.test.test-d1 */
const testD1 = makeD1({
  migrations: new URL("../../migrations/d1/", import.meta.url).href,
  tables: ["plover_outbox"],
});

beforeEach(() => Effect.runPromise(testD1.resetDatabase));

class NotesDb extends Context.Service<NotesDb, D1Drizzle>()(
  "@r_masseater/plover-worker/drizzle-d1/outbox.test/NotesDb",
) {}

/** @hime5 plover.outbox.test.note-added */
const NoteAdded = Schema.Struct({ id: Schema.String });

type Note = typeof NoteAdded.Type;

type D1Drizzle = Parameters<typeof d1Outbox>[0];

const run = <Success, Failure>(
  use: (drizzle: D1Drizzle, notes: D1Outbox<Note>) => Effect.Effect<Success, Failure>,
): Promise<Success> =>
  testD1.database.pipe(
    Effect.flatMap((database) => Layer.build(drizzleD1Layer(NotesDb, database, {}))),
    Effect.map(Context.get(NotesDb)),
    Effect.flatMap((drizzle) => use(drizzle, d1Outbox(drizzle, "notes", NoteAdded))),
    Effect.scoped,
    Effect.provide(TestClock.layer()),
    Effect.runPromise,
  );

/** @hime5 plover.outbox.test.sent */
type Sent = MutableRef.MutableRef<readonly Readonly<{ id: string; message: Note }>[]>;

const noneSent = (): Sent =>
  MutableRef.make<readonly Readonly<{ id: string; message: Note }>[]>([]);

/** @hime5 plover.outbox.test.batch-bytes */
const BATCH_BYTES = 256_000;

const queueTo = (sent: Sent): OutboxQueue<Note> => ({
  sendBatch: (messages): Promise<unknown> => {
    const bodies = pipe(
      messages,
      Arr.map(({ body }) => body),
    );
    const bytes = pipe(
      bodies,
      Arr.map(({ message }) => message.id.length),
      Num.sumAll,
    );
    if (bytes > BATCH_BYTES) {
      return Promise.reject(new Error(`batch size of ${bytes} bytes exceeds limit`));
    }
    MutableRef.update(sent, Arr.appendAll(bodies));
    return Promise.resolve();
  },
});

const messagesOf = (sent: Sent): readonly Note[] =>
  pipe(
    MutableRef.get(sent),
    Arr.map(({ message }) => message),
  );

const idsOf = (sent: Sent): readonly string[] =>
  pipe(
    MutableRef.get(sent),
    Arr.map(({ id }) => id),
  );

const stored = (
  { atomically }: D1Drizzle,
  notes: D1Outbox<Note>,
  messages: Arr.NonEmptyReadonlyArray<Note>,
): Effect.Effect<void> =>
  notes.put(messages).pipe(Effect.flatMap(atomically), Effect.orDie, Effect.asVoid);

/** @hime5 plover.outbox.test.notes */
const NOTES: Arr.NonEmptyReadonlyArray<Note> = [{ id: "a" }, { id: "b" }];

test("outbox messages written with the writes reach the queue once, each under its own id, and leave the table", () =>
  run((drizzle, notes) =>
    Effect.gen(function* outbox() {
      const sent = noneSent();
      yield* stored(drizzle, notes, NOTES);
      const first = yield* notes.drain(queueTo(sent));
      const second = yield* notes.drain(queueTo(sent));

      expect({
        first,
        second,
        sent: messagesOf(sent),
        ids: pipe(idsOf(sent), Arr.dedupe).length,
        left: yield* drizzle.db.select().from(ploverOutbox),
      }).toStrictEqual({ first: 2, second: 0, sent: NOTES, ids: 2, left: [] });
    }),
  ));

/** @hime5 plover.outbox.test.many */
const MANY = 90;

/** @hime5 plover.outbox.test.long-id */
const LONG_ID = 5000;

/** @hime5 plover.outbox.test.many-notes */
const MANY_NOTES = Arr.makeBy(MANY, (index) => ({ id: Str.padEnd(LONG_ID, "x")(`${index}`) }));

test("outbox messages beyond what one statement stores and one batch sends all reach the queue in order", () =>
  run((drizzle, notes) =>
    Effect.gen(function* many() {
      const sent = noneSent();
      yield* stored(drizzle, notes, MANY_NOTES);
      const drained = yield* notes.drain(queueTo(sent));

      expect({ drained, sent: messagesOf(sent) }).toStrictEqual({
        drained: MANY,
        sent: MANY_NOTES,
      });
    }),
  ));

/** @hime5 plover.outbox.test.drains */
const DRAINS = 5;

test("drains that run at the same time never send the same message twice", () =>
  run((drizzle, notes) =>
    Effect.gen(function* together() {
      const sent = noneSent();
      yield* stored(drizzle, notes, MANY_NOTES);
      const drains = Arr.makeBy(DRAINS, () => notes.drain(queueTo(sent)));
      const drained = yield* Effect.all(drains, { concurrency: "unbounded" });

      expect({ drained: Num.sumAll(drained), sent: messagesOf(sent) }).toStrictEqual({
        drained: MANY,
        sent: MANY_NOTES,
      });
    }),
  ));

/** @hime5 plover.outbox.test.old-rows */
const OLD_ROWS = [
  { id: 9001, topic: "notes", body: '{"title":"written before the schema changed"}' },
  { id: 9002, topic: "notes", body: `{"id":"${Str.repeat(BATCH_BYTES)("x")}"}` },
  { id: 9003, topic: "notes", body: '{"id":"written by an older plover"}' },
];

const everyRow = (
  drizzle: D1Drizzle,
  values: Readonly<Partial<typeof ploverOutbox.$inferInsert>>,
): Effect.Effect<void> =>
  drizzle.db
    .update(ploverOutbox)
    .set(values)
    .where(eq(ploverOutbox.topic, "notes"))
    .pipe(Effect.orDie, Effect.asVoid);

test("a message that cannot be read or sent waits an hour on its own and does not hold up the others", () =>
  run((drizzle, notes) =>
    Effect.gen(function* aside() {
      const sent = noneSent();
      yield* drizzle.db.insert(ploverOutbox).values(OLD_ROWS);
      yield* stored(drizzle, notes, NOTES);
      const drained = yield* notes.drain(queueTo(sent));
      const left = yield* drizzle.db.select({ id: ploverOutbox.id }).from(ploverOutbox);
      yield* everyRow(drizzle, { body: '{"id":"repaired"}' });
      const early = yield* notes.drain(queueTo(sent));
      yield* TestClock.adjust("1 hour");
      const later = yield* notes.drain(queueTo(sent));

      expect({ drained, early, later, left, ids: idsOf(sent) }).toMatchObject({
        drained: 3,
        early: 0,
        later: 2,
        left: [{ id: 9001 }, { id: 9002 }],
        ids: ["notes/9003", expect.any(String), expect.any(String), "notes/9001", "notes/9002"],
      });
    }),
  ));

test("a message too large for a queue is refused when it is written", () =>
  run((_drizzle, notes) =>
    Effect.gen(function* large() {
      const refused = yield* notes.put([{ id: Str.repeat(BATCH_BYTES)("x") }]).pipe(Effect.flip);

      expect(refused).toBeInstanceOf(OutboxMessageTooLarge);
    }),
  ));

/** @hime5 plover.outbox.test.broken */
const BROKEN: OutboxQueue<Note> = {
  sendBatch: () => Promise.reject(new Error("the queue is down")),
};

test("messages of a failed send are given back at once, and those of a drain that was cut off after five minutes", () =>
  run((drizzle, notes) =>
    Effect.gen(function* givenBack() {
      const sent = noneSent();
      yield* stored(drizzle, notes, NOTES);
      const failed = yield* notes.drain(BROKEN).pipe(Effect.exit);
      const again = yield* notes.drain(queueTo(sent));
      yield* stored(drizzle, notes, NOTES);
      yield* everyRow(drizzle, { claimedUntil: 300_000, claimedBy: "cut off" });
      const early = yield* notes.drain(queueTo(sent));
      yield* TestClock.adjust("5 minutes");
      const later = yield* notes.drain(queueTo(sent));

      expect({ failed: Exit.isFailure(failed), again, early, later }).toStrictEqual({
        failed: true,
        again: 2,
        early: 0,
        later: 2,
      });
    }),
  ));
