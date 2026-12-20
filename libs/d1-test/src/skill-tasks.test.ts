import { pathToFileURL } from "node:url";

import { layer as nodeFileSystem } from "@effect/platform-node-shared/NodeFileSystem";
import { layer as nodePath } from "@effect/platform-node-shared/NodePath";
import { layer } from "@effect/vitest";
import { Config, Effect, Layer, Option, Predicate, Schema } from "effect";
import { expect } from "vite-plus/test";

import { makeD1 } from "#/fake-d1/index.ts";
import type { D1 } from "#/fake-d1/index.ts";

import { MISNAMED_TABLE, REFERENCE, UNLISTED_TABLE } from "./skill-tasks.test.fixture.ts";
import type { Solution } from "./skill-tasks.test.fixture.ts";

/** @hime5 d1-test.test.skill-tasks.maker */
type Maker = (migrations: string) => D1;

const makerOf =
  ({ tables }: Solution): Maker =>
  (migrations) =>
    makeD1({ migrations, tables });

const taggedError = Schema.TaggedError;

class GradeError extends taggedError<GradeError, { readonly brand: unique symbol }>()(
  "GradeError",
  { message: Schema.String },
) {}

/** @hime5 d1-test.test.skill-tasks.timeout */
const TIMEOUT = 60_000;

/** @hime5 d1-test.test.skill-tasks.migrations */
const MIGRATIONS = new URL("./fake-d1/fixtures/migrations/", import.meta.url).href;

/** @hime5 d1-test.test.skill-tasks.candidate-variable */
const CANDIDATE_VARIABLE = "D1_TEST_TEST_WITH_D1_CANDIDATE";

/** @hime5 d1-test.test.skill-tasks.export-name */
const EXPORT_NAME = "makeTestD1";

/** @hime5 d1-test.test.skill-tasks.insert-note */
const INSERT_NOTE = "INSERT INTO notes (body) VALUES ('kept')";

/** @hime5 d1-test.test.skill-tasks.count-notes */
const COUNT_NOTES = "SELECT count(*) AS count FROM notes";

/** @hime5 d1-test.test.skill-tasks.no-rows */
const NO_ROWS = 0;

const failed = (message: string): GradeError => GradeError.make({ message });

const failedWith =
  (message: string) =>
  (cause: unknown): GradeError =>
    failed(`${message}: ${String(cause)}`);

const gradeMaker = (maker: Maker): Effect.Effect<void, GradeError> =>
  Effect.gen(function* gradeD1() {
    const d1 = maker(MIGRATIONS);
    const database = yield* d1.database;
    yield* Effect.tryPromise({
      try: () => database.prepare(INSERT_NOTE).run(),
      catch: failedWith("could not insert a note"),
    });
    yield* d1.resetDatabase.pipe(
      Effect.catchDefect((defect) => Effect.fail(failed(`the reset failed: ${String(defect)}`))),
    );
    const count = yield* Effect.tryPromise({
      try: () => database.prepare(COUNT_NOTES).first<number>("count"),
      catch: failedWith("could not count the notes"),
    });
    yield* Effect.filterOrFail(
      Effect.succeed(count),
      (rows) => rows === NO_ROWS,
      (rows) => failed(`expected no rows after the reset, got ${String(rows)}`),
    );
  });

const messageOf = (graded: Effect.Effect<void, GradeError>): Effect.Effect<string> =>
  graded.pipe(
    Effect.as("the wrong solution passed"),
    Effect.catchTag("GradeError", ({ message }) => Effect.succeed(message)),
  );

const isMaker = (value: unknown): value is Maker => Predicate.isFunction(value);

const loaded = (file: string): Effect.Effect<Maker, GradeError> =>
  Effect.tryPromise({
    try: (): Promise<unknown> => import(pathToFileURL(file).href),
    catch: failedWith(`could not import ${file}`),
  }).pipe(
    Effect.filterOrFail(
      (module): module is Readonly<Record<string, unknown>> =>
        Predicate.hasProperty(module, EXPORT_NAME),
      () => failed(`${file} must export ${EXPORT_NAME}`),
    ),
    Effect.map((module) => module[EXPORT_NAME]),
    Effect.filterOrFail(isMaker, () => failed(`${file} must export makeTestD1`)),
  );

/** @hime5 d1-test.test.skill-tasks.candidate */
const candidate = Config.option(Config.String(CANDIDATE_VARIABLE)).pipe(
  Effect.orElseSucceed(() => Option.none<string>()),
);

layer(Layer.mergeAll(nodeFileSystem, nodePath), { excludeTestServices: true })(
  "skill task: test-with-d1",
  (it) => {
    it.effect("accepts makeD1 with the notes table", () => gradeMaker(makerOf(REFERENCE)), TIMEOUT);

    it.effect(
      `grades the module in ${CANDIDATE_VARIABLE}`,
      () =>
        candidate.pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.void,
              onSome: (file) => loaded(file).pipe(Effect.flatMap(gradeMaker)),
            }),
          ),
        ),
      TIMEOUT,
    );

    it.effect(
      "rejects a solution that lists no table",
      () =>
        Effect.gen(function* unlistedTable() {
          const message = yield* messageOf(gradeMaker(makerOf(UNLISTED_TABLE)));

          expect(message).toBe("expected no rows after the reset, got 1");
        }),
      TIMEOUT,
    );

    it.effect(
      "rejects a solution that lists a table the migration does not create",
      () =>
        Effect.gen(function* misnamedTable() {
          const message = yield* messageOf(gradeMaker(makerOf(MISNAMED_TABLE)));

          expect(message).toContain("the reset failed");
        }),
      TIMEOUT,
    );
  },
);
