import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

import { it } from "@effect/vitest";
import {
  Array as Arr,
  Boolean as Bool,
  Config,
  Effect,
  Option,
  Predicate,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { expect } from "vite-plus/test";

import { containingPattern, searchKeyOf } from "#/build-pattern/index.ts";

import { RAW_PATTERN, REFERENCE, UNCONVERTED_KEY } from "./skill-tasks.test.fixture.ts";
import type { Solution } from "./skill-tasks.test.fixture.ts";

/** @hime5 like-pattern.test.skill-tasks.notes */
type Notes = Readonly<{
  noteKey: (body: string) => string;
  notePattern: (term: string) => string;
}>;

const identity = (text: string): string => text;

const raw = (term: string): string => `%${term}%`;

const notesOf = ({ convertsKey, convertsPattern }: Solution): Notes => ({
  noteKey: Bool.match(convertsKey, { onTrue: () => searchKeyOf, onFalse: () => identity }),
  notePattern: Bool.match(convertsPattern, { onTrue: () => containingPattern, onFalse: () => raw }),
});

const taggedError = Schema.TaggedError;

class GradeError extends taggedError<GradeError, { readonly brand: unique symbol }>()(
  "GradeError",
  { message: Schema.String },
) {}

/** @hime5 like-pattern.test.skill-tasks.bodies */
const BODIES = ["Save 100%", "1000 yen", "a_b", "axb"] as const;

/** @hime5 like-pattern.test.skill-tasks.searches */
const SEARCHES = [
  { term: "100%", expected: ["Save 100%"] },
  { term: "a_b", expected: ["a_b"] },
  { term: "save", expected: ["Save 100%"] },
] as const;

/** @hime5 like-pattern.test.skill-tasks.long-term-length */
const LONG_TERM_LENGTH = 120;

/** @hime5 like-pattern.test.skill-tasks.long-term */
const LONG_TERM = Str.repeat(LONG_TERM_LENGTH)("x");

/** @hime5 like-pattern.test.skill-tasks.pattern-bytes */
const PATTERN_BYTES = 50;

/** @hime5 like-pattern.test.skill-tasks.timeout */
const TIMEOUT = 30_000;

/** @hime5 like-pattern.test.skill-tasks.create-table */
const CREATE_TABLE = "CREATE TABLE notes (body TEXT NOT NULL, search_key TEXT NOT NULL)";

/** @hime5 like-pattern.test.skill-tasks.insert-note */
const INSERT_NOTE = "INSERT INTO notes (body, search_key) VALUES (?, ?)";

/** @hime5 like-pattern.test.skill-tasks.select-notes */
const SELECT_NOTES = "SELECT body FROM notes WHERE search_key LIKE ? ORDER BY rowid";

/** @hime5 like-pattern.test.skill-tasks.candidate-variable */
const CANDIDATE_VARIABLE = "LIKE_PATTERN_SEARCH_D1_WITH_LIKE_CANDIDATE";

/** @hime5 like-pattern.test.skill-tasks.utf8 */
const utf8 = new TextEncoder();

const failed = (message: string): GradeError => GradeError.make({ message });

/** @hime5 like-pattern.test.skill-tasks.search */
type Search = Readonly<{ term: string; expected: readonly string[] }>;

const searched = (solution: Notes, term: string): Effect.Effect<readonly string[]> =>
  Effect.acquireUseRelease(
    Effect.sync(() => new DatabaseSync(":memory:")),
    (database) =>
      Effect.gen(function* searchNotes() {
        yield* Effect.sync(() => {
          database.exec(CREATE_TABLE);
        });
        const insert = database.prepare(INSERT_NOTE);
        yield* Effect.forEach(
          BODIES,
          (body) => Effect.sync(() => insert.run(body, solution.noteKey(body))),
          { concurrency: 1, discard: true },
        );
        const rows = database.prepare(SELECT_NOTES).all(solution.notePattern(term));
        return pipe(
          rows,
          Arr.map((row) => String(row["body"])),
        );
      }),
    (database) =>
      Effect.sync(() => {
        database.close();
      }),
  );

const gradeSearch =
  (solution: Notes) =>
  ({ term, expected }: Search): Effect.Effect<void, GradeError> =>
    searched(solution, term).pipe(
      Effect.filterOrFail(
        (rows) => Arr.join(rows, ", ") === Arr.join(expected, ", "),
        (rows) =>
          failed(
            `searching ${term} expected [${Arr.join(expected, ", ")}], got [${Arr.join(rows, ", ")}]`,
          ),
      ),
      Effect.asVoid,
    );

const gradeLength = (solution: Notes): Effect.Effect<void, GradeError> =>
  Effect.succeed(utf8.encode(solution.notePattern(LONG_TERM)).byteLength).pipe(
    Effect.filterOrFail(
      (bytes) => bytes <= PATTERN_BYTES,
      (bytes) =>
        failed(`the pattern of a long term is ${bytes} bytes, D1 accepts ${PATTERN_BYTES}`),
    ),
    Effect.asVoid,
  );

const grade = (solution: Notes): Effect.Effect<void, GradeError> =>
  Effect.forEach(SEARCHES, gradeSearch(solution), { concurrency: 1, discard: true }).pipe(
    Effect.andThen(gradeLength(solution)),
  );

const messageOf = (graded: Effect.Effect<void, GradeError>): Effect.Effect<string> =>
  graded.pipe(
    Effect.as("the wrong solution passed"),
    Effect.catchTag("GradeError", ({ message }) => Effect.succeed(message)),
  );

const isSolution = (value: unknown): value is Notes =>
  Predicate.hasProperty(value, "noteKey") && Predicate.hasProperty(value, "notePattern");

const loaded = (file: string): Effect.Effect<Notes, GradeError> =>
  Effect.tryPromise({
    try: (): Promise<unknown> => import(pathToFileURL(file).href),
    catch: (cause) => failed(`could not import ${file}: ${String(cause)}`),
  }).pipe(
    Effect.filterOrFail(isSolution, () => failed(`${file} must export noteKey and notePattern`)),
  );

/** @hime5 like-pattern.test.skill-tasks.candidate */
const candidate = Config.option(Config.String(CANDIDATE_VARIABLE)).pipe(
  Effect.orElseSucceed(() => Option.none<string>()),
);

it.effect(
  "skill task: search-d1-with-like accepts the reference solution",
  () => grade(notesOf(REFERENCE)),
  TIMEOUT,
);

it.effect(
  `skill task: search-d1-with-like grades the module in ${CANDIDATE_VARIABLE}`,
  () =>
    candidate.pipe(
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.void,
          onSome: (file) => loaded(file).pipe(Effect.flatMap(grade)),
        }),
      ),
    ),
  TIMEOUT,
);

it.effect(
  "skill task: search-d1-with-like rejects a pattern written from the raw term",
  () =>
    Effect.gen(function* rawPattern() {
      const message = yield* messageOf(grade(notesOf(RAW_PATTERN)));

      expect(message).toBe("searching 100% expected [Save 100%], got [Save 100%, 1000 yen]");
    }),
  TIMEOUT,
);

it.effect(
  "skill task: search-d1-with-like rejects a converted pattern against an unconverted key",
  () =>
    Effect.gen(function* unconvertedKey() {
      const message = yield* messageOf(grade(notesOf(UNCONVERTED_KEY)));

      expect(message).toBe("searching 100% expected [Save 100%], got []");
    }),
  TIMEOUT,
);
