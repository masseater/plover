import { pathToFileURL } from "node:url";

import type { D1Database } from "@cloudflare/workers-types";
import { it } from "@effect/vitest";
import { makeD1 } from "@r_masseater/kelvorin";
import { asc, eq } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { Array as Arr, Config, Context, Effect, Option, Predicate, pipe } from "effect";
import { beforeEach, expect } from "vite-plus/test";

import { withDrizzleD1 } from "./connection.ts";
import type { D1Drizzle } from "./connection.ts";

/** @hime5 tarnivel.replace-note.test.test-d1 */
const testD1 = makeD1({
  migrations: new URL("./fixtures/migrations/", import.meta.url).href,
  tables: ["notes"],
});

beforeEach(() => Effect.runPromise(testD1.resetDatabase));

class NotesDb extends Context.Service<NotesDb, D1Drizzle>()(
  "@r_masseater/tarnivel/connect-drizzle/replace-note.test/NotesDb",
) {}

/** @hime5 tarnivel.replace-note.test.notes */
const notes = sqliteTable("notes", { id: integer().primaryKey(), title: text().notNull() });

type Note = Readonly<typeof notes.$inferSelect>;

/** @hime5 tarnivel.replace-note.test.listed */
const listed = NotesDb.pipe(
  Effect.flatMap(({ db }) => db.select().from(notes).orderBy(asc(notes.id))),
);

/** @hime5 tarnivel.replace-note.test.replace-note */
type ReplaceNote = (database: D1Database, from: number, to: Note) => Effect.Effect<unknown, object>;

/** @hime5 tarnivel.replace-note.test.candidate-variable */
const CANDIDATE_VARIABLE = "TARNIVEL_QUERY_D1_WITH_DRIZZLE_CANDIDATE";

/** @hime5 tarnivel.replace-note.test.export-name */
const EXPORT_NAME = "replaceNote";

/** @hime5 tarnivel.replace-note.test.removed */
const REMOVED = 1;

/** @hime5 tarnivel.replace-note.test.taken */
const TAKEN: Note = { id: 2, title: "kept" };

/** @hime5 tarnivel.replace-note.test.free */
const FREE: Note = { id: 3, title: "new" };

const reference: ReplaceNote = (database, from, to) =>
  NotesDb.pipe(
    Effect.flatMap(({ db, atomically }) =>
      atomically([db.delete(notes).where(eq(notes.id, from)), db.insert(notes).values(to)]),
    ),
    withDrizzleD1(NotesDb, database, {}),
  );

const oneByOne: ReplaceNote = (database, from, to) =>
  NotesDb.pipe(
    Effect.flatMap(({ db }) =>
      db
        .delete(notes)
        .where(eq(notes.id, from))
        .pipe(Effect.andThen(db.insert(notes).values(to))),
    ),
    withDrizzleD1(NotesDb, database, {}),
  );

const idsAfter = (replaceNote: ReplaceNote, to: Note): Effect.Effect<string> =>
  Effect.gen(function* after() {
    const database = yield* testD1.database;
    const connected = withDrizzleD1(NotesDb, database, {});
    const seeded = NotesDb.pipe(
      Effect.flatMap(({ db }) => db.insert(notes).values([{ id: REMOVED, title: "old" }, TAKEN])),
    );
    yield* testD1.resetDatabase;
    yield* connected(seeded).pipe(Effect.orDie);
    const outcome = yield* replaceNote(database, REMOVED, to).pipe(
      Effect.match({ onFailure: () => "failure", onSuccess: () => "success" }),
    );
    const rows = yield* connected(listed).pipe(Effect.orDie);
    const ids = pipe(
      rows,
      Arr.map(({ id }) => String(id)),
      Arr.join(","),
    );
    return `${outcome} with ${ids}`;
  });

const problemOf =
  (replaceNote: ReplaceNote) =>
  (to: Note, expected: string): Effect.Effect<Option.Option<string>> =>
    idsAfter(replaceNote, to).pipe(
      Effect.map((left) =>
        pipe(
          Option.some(`storing note ${to.id} expected ${expected}, got ${left}`),
          Option.filter(() => left !== expected),
        ),
      ),
    );

const problemsOf = (replaceNote: ReplaceNote): Effect.Effect<readonly string[]> => {
  const problem = problemOf(replaceNote);
  return Effect.all([problem(FREE, "success with 2,3"), problem(TAKEN, "failure with 1,2")], {
    concurrency: 1,
  }).pipe(Effect.map(Arr.getSomes));
};

const accepted = (replaceNote: ReplaceNote): Effect.Effect<void> =>
  problemsOf(replaceNote).pipe(
    Effect.flatMap((problems) =>
      Effect.sync(() => {
        expect(problems).toStrictEqual([]);
      }),
    ),
  );

const isReplaceNote = (value: unknown): value is ReplaceNote => Predicate.isFunction(value);

const loaded = (file: string): Effect.Effect<ReplaceNote> =>
  Effect.promise((): Promise<unknown> => import(pathToFileURL(file).href)).pipe(
    Effect.map((module) => Predicate.hasProperty(module, EXPORT_NAME) && module[EXPORT_NAME]),
    Effect.filterOrElse(isReplaceNote, () => Effect.die(`${file} must export ${EXPORT_NAME}`)),
  );

/** @hime5 tarnivel.replace-note.test.candidate */
const candidate = Config.option(Config.String(CANDIDATE_VARIABLE)).pipe(
  Effect.orElseSucceed(() => Option.none<string>()),
);

it.effect("skill task: query-d1-with-drizzle accepts both writes in atomically", () =>
  accepted(reference),
);

it.effect(`skill task: query-d1-with-drizzle grades the module in ${CANDIDATE_VARIABLE}`, () =>
  candidate.pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.void,
        onSome: (file) => loaded(file).pipe(Effect.flatMap(accepted)),
      }),
    ),
  ),
);

it.effect("skill task: query-d1-with-drizzle rejects writes that run one after another", () =>
  Effect.gen(function* separate() {
    const problems = yield* problemsOf(oneByOne);

    expect(problems).toStrictEqual([
      "storing note 2 expected failure with 1,2, got failure with 2",
    ]);
  }),
);
