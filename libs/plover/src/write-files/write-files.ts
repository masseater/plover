import { Effect, FileSystem, Path } from "effect";
import type { PlatformError } from "effect";
import { format } from "oxfmt";

import { BuildError } from "#/build-error/index.ts";

/** @internal */
export const formatted = (file: string, code: string): Effect.Effect<string, BuildError> =>
  Effect.tryPromise({
    try: () => format(file, code),
    catch: (cause) =>
      BuildError.make({ message: `plover could not format ${file}: ${String(cause)}` }),
  }).pipe(Effect.map((result) => result.code));

/** @internal */
export const writeChanged = (
  file: string,
  text: string,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* write() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const current = yield* fs.readFileString(file).pipe(Effect.orElseSucceed(() => ""));
    if (current !== text) {
      yield* fs.makeDirectory(path.dirname(file), { recursive: true });
      yield* fs.writeFileString(file, text);
    }
  });
