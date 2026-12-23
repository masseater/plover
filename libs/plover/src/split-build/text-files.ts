import { Array as Arr, Effect, FileSystem, Path, String as Str, pipe } from "effect";
import type { PlatformError } from "effect";

/**
 * @hime5 plover.text-files.text-file
 * @internal
 */
export interface TextFile {
  readonly file: string;
  readonly text: string;
}

/** @internal */
export const textFilesIn = (
  directory: string,
  extension: string,
): Effect.Effect<
  readonly TextFile[],
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* read() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const names = yield* fs.readDirectory(directory, { recursive: true });
    const hasExtension = Str.endsWith(extension);
    return yield* Effect.forEach(
      pipe(names, Arr.filter(hasExtension)),
      (name) => {
        const file = path.join(directory, name);
        return fs.readFileString(file).pipe(Effect.map((text) => ({ file, text })));
      },
      { concurrency: 16 },
    );
  });
