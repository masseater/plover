import { fileURLToPath } from "node:url";

import { layer } from "@effect/vitest";
import {
  Array as Arr,
  Config,
  Effect,
  FileSystem,
  Option,
  Path,
  Predicate,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { createBuilder } from "vite-plus";
import { expect } from "vite-plus/test";

import { nodeServices } from "#/node-services.ts";

import {
  RENAMED_EXPORT,
  START_PLOVER_APP_REFERENCE,
  WITHOUT_ICON,
} from "./skill-tasks.test.fixture.ts";
import type { Mistake } from "./skill-tasks.test.fixture.ts";

const taggedError = Schema.TaggedError;

class GradeError extends taggedError<GradeError, { readonly brand: unique symbol }>()(
  "GradeError",
  { message: Schema.String },
) {}

/** @hime5 plover.test.skill-tasks.package-root */
const PACKAGE_ROOT = fileURLToPath(new URL("../", import.meta.url));

/** @hime5 plover.test.skill-tasks.work-folder */
const WORK_FOLDER = ["node_modules", ".cache", "skill-tasks", "start-plover-app"] as const;

/** @hime5 plover.test.skill-tasks.timeout */
const TIMEOUT = 180_000;

/** @hime5 plover.test.skill-tasks.candidate-variable */
const CANDIDATE_VARIABLE = "PLOVER_START_PLOVER_APP_CANDIDATE";

const failed = (message: string): GradeError => GradeError.make({ message });

const messageOfCause = (cause: unknown): string =>
  Option.match(Option.liftPredicate(cause, Predicate.isError), {
    onNone: () => String(cause),
    onSome: ({ message }) => message,
  });

const failedWith =
  (message: string) =>
  (cause: unknown): GradeError =>
    failed(`${message}: ${messageOfCause(cause)}`);

const mistaken = (
  files: Readonly<Record<string, string>>,
  mistake: Mistake,
): Readonly<Record<string, string>> =>
  pipe(
    files,
    Rec.filter((_text, file) => !Arr.contains(mistake.remove, file)),
    Rec.map((text, file) =>
      Option.match(Rec.get(mistake.replace, file), {
        onNone: () => text,
        onSome: ([from, to]) => Str.replace(from, to)(text),
      }),
    ),
  );

const written = (
  name: string,
  files: Readonly<Record<string, string>>,
): Effect.Effect<string, GradeError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* writeApp() {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = path.join(PACKAGE_ROOT, ...WORK_FOLDER, name);
    yield* fileSystem.remove(root, { recursive: true, force: true });
    yield* Effect.forEach(
      Rec.toEntries(files),
      ([file, text]) => {
        const target = path.join(root, file);
        return fileSystem
          .makeDirectory(path.dirname(target), { recursive: true })
          .pipe(Effect.andThen(fileSystem.writeFileString(target, text)));
      },
      { concurrency: 1, discard: true },
    );
    const scope = path.join(root, "node_modules", "@r_masseater");
    yield* fileSystem.makeDirectory(scope, { recursive: true });
    yield* fileSystem.symlink(PACKAGE_ROOT, path.join(scope, "plover"));
    return root;
  }).pipe(Effect.mapError(failedWith("could not write the app")));

const built = (root: string): Effect.Effect<void, GradeError, FileSystem.FileSystem | Path.Path> =>
  Effect.tryPromise({
    try: () => createBuilder({ root, mode: "production", logLevel: "silent" }),
    catch: failedWith("could not create the builder"),
  }).pipe(
    Effect.flatMap((builder) =>
      Effect.tryPromise({
        try: () => builder.buildApp(),
        catch: failedWith("the build failed"),
      }),
    ),
    Effect.andThen(
      Effect.gen(function* generated() {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const files = [
          path.join(root, "dist", "ssr", "index.js"),
          path.join(root, "src", "generated", "plover.ts"),
        ];
        yield* Effect.forEach(
          files,
          (file) =>
            fileSystem.readFileString(file).pipe(
              Effect.filterOrFail(Str.isNonEmpty, () => failed(`${file} is empty`)),
              Effect.mapError(failedWith(`${file} is missing`)),
            ),
          { concurrency: 1, discard: true },
        );
      }),
    ),
  );

const messageOf = <Requirements>(
  graded: Effect.Effect<void, GradeError, Requirements>,
): Effect.Effect<string, never, Requirements> =>
  graded.pipe(
    Effect.as("the wrong solution passed"),
    Effect.catchTag("GradeError", ({ message }) => Effect.succeed(message)),
  );

const gradeFiles = (
  name: string,
  files: Readonly<Record<string, string>>,
): Effect.Effect<void, GradeError, FileSystem.FileSystem | Path.Path> =>
  written(name, files).pipe(Effect.flatMap(built));

/** @hime5 plover.test.skill-tasks.candidate */
const candidate = Config.option(Config.String(CANDIDATE_VARIABLE)).pipe(
  Effect.orElseSucceed(() => Option.none<string>()),
);

layer(nodeServices)("skill task: start-plover-app", (it) => {
  it.effect(
    "accepts the app of the use case",
    () => gradeFiles("reference", START_PLOVER_APP_REFERENCE),
    TIMEOUT,
  );

  it.effect(
    `grades the app in ${CANDIDATE_VARIABLE}`,
    () =>
      candidate.pipe(Effect.flatMap(Option.match({ onNone: () => Effect.void, onSome: built }))),
    TIMEOUT,
  );

  it.effect(
    "rejects an app without src/icon.svg",
    () =>
      Effect.gen(function* withoutIcon() {
        const message = yield* messageOf(
          gradeFiles("without-icon", mistaken(START_PLOVER_APP_REFERENCE, WITHOUT_ICON)),
        );

        expect(message).toContain("src/icon.svg");
      }),
    TIMEOUT,
  );

  it.effect(
    "rejects an app that exports App instead of app",
    () =>
      Effect.gen(function* renamedExport() {
        const message = yield* messageOf(
          gradeFiles("renamed-export", mistaken(START_PLOVER_APP_REFERENCE, RENAMED_EXPORT)),
        );

        expect(message).toContain('"app" is not exported');
      }),
    TIMEOUT,
  );
});
