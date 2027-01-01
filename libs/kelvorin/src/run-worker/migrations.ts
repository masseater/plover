import { Array as Arr, Effect, FileSystem, Path, Schema, String as Str, pipe } from "effect";

const taggedError = Schema.TaggedError;

/** @internal */
export class NoMigrations extends taggedError<NoMigrations, { readonly brand: unique symbol }>()(
  "NoMigrations",
  { message: Schema.String },
  { identifier: "NoMigrations" },
) {}

/** @hime5 kelvorin.migrations.breakpoint */
const BREAKPOINT = "--> statement-breakpoint";

/** @internal */
export const migrationStatements = Effect.fn(function* migrationStatements(folder: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* fs.readDirectory(folder, { recursive: true });
  const found = pipe(names, Arr.filter(Str.endsWith(".sql")), Arr.sortBy(Str.Order));
  const files = yield* Effect.filterOrFail(Effect.succeed(found), Arr.isReadonlyArrayNonEmpty, () =>
    NoMigrations.make({ message: `${folder} holds no .sql file` }),
  );
  const scripts = yield* Effect.forEach(
    files,
    (file) => fs.readFileString(path.join(folder, file)),
    { concurrency: 1 },
  );
  return pipe(
    scripts,
    Arr.flatMap(Str.split(BREAKPOINT)),
    Arr.map(Str.trim),
    Arr.filter(Str.isNonEmpty),
  );
});
