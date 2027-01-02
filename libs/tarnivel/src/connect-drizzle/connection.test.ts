import { it } from "@effect/vitest";
import { makeD1 } from "@r_masseater/kelvorin";
import { asc } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { Array as Arr, Context, Effect, Option, pipe } from "effect";
import { beforeEach, expect } from "vite-plus/test";

import { withDrizzleD1 } from "./connection.ts";
import type { AtomicRows, D1Drizzle } from "./connection.ts";

/** @hime5 tarnivel.connection.test.test-d1 */
const testD1 = makeD1({
  migrations: new URL("./fixtures/migrations/", import.meta.url).href,
  tables: ["notes"],
});

beforeEach(() => Effect.runPromise(testD1.resetDatabase));

class NotesDb extends Context.Service<NotesDb, D1Drizzle>()(
  "@r_masseater/tarnivel/connect-drizzle/connection.test/NotesDb",
) {}

/** @hime5 tarnivel.connection.test.notes */
const notes = sqliteTable("notes", { id: integer().primaryKey(), title: text().notNull() });

type Note = Readonly<typeof notes.$inferSelect>;

/** @hime5 tarnivel.connection.test.listed */
const listed = NotesDb.pipe(
  Effect.flatMap(({ db }) => db.select().from(notes).orderBy(asc(notes.id))),
);

/** @hime5 tarnivel.connection.test.kept-note */
const KEPT_NOTE: Note = { id: 1, title: "first" };

/** @hime5 tarnivel.connection.test.later-note */
const LATER_NOTE: Note = { id: 2, title: "second" };

const inNotes = <Success, Failure>(
  effect: Effect.Effect<Success, Failure, NotesDb>,
): Effect.Effect<Success, Failure> =>
  testD1.database.pipe(Effect.flatMap((database) => withDrizzleD1(NotesDb, database, {})(effect)));

const together = (
  rows: Arr.NonEmptyReadonlyArray<Note>,
): Effect.Effect<AtomicRows, EffectDrizzleQueryError, NotesDb> =>
  NotesDb.pipe(
    Effect.flatMap(({ db, atomically }) =>
      atomically(
        pipe(
          rows,
          Arr.map((row) => db.insert(notes).values(row)),
        ),
      ),
    ),
  );

it.effect("a query reads the rows that a write of the same connection stored", () =>
  inNotes(
    Effect.gen(function* written() {
      const { db } = yield* NotesDb;
      yield* db.insert(notes).values(KEPT_NOTE);
      const rows = yield* listed;

      expect(rows).toStrictEqual([KEPT_NOTE]);
    }),
  ),
);

it.effect("atomic writes are stored together", () =>
  inNotes(
    Effect.gen(function* stored() {
      yield* together([KEPT_NOTE, LATER_NOTE]);
      const rows = yield* listed;

      expect(rows).toStrictEqual([KEPT_NOTE, LATER_NOTE]);
    }),
  ),
);

it.effect("a write that fails takes back the atomic writes before it", () =>
  inNotes(
    Effect.gen(function* undone() {
      const failed = yield* together([KEPT_NOTE, KEPT_NOTE]).pipe(Effect.flip, Effect.option);
      const rows = yield* listed;

      expect(Option.isSome(failed)).toBe(true);
      expect(rows).toStrictEqual([]);
    }),
  ),
);
