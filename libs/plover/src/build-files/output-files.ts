import { Array as Arr, Effect, FileSystem, Path, String as Str, pipe } from "effect";
import type { PlatformError } from "effect";

/**
 * @hime5 plover.output-files.dist
 * @internal
 */
export const DIST = "dist";

/**
 * @hime5 plover.build-app.client
 * @internal
 */
export const CLIENT = "client";

/**
 * @hime5 plover.build-app.worker
 * @internal
 */
export const WORKER = "ssr";

/**
 * @hime5 plover.output-files.files
 * @internal
 */
export type Files = FileSystem.FileSystem | Path.Path;

/**
 * @hime5 plover.output-files.build-directories
 * @internal
 */
export interface BuildDirectories {
  readonly root: string;
  readonly client: string;
  readonly worker: string;
}

/** @internal */
export const hasExtension =
  (...names: readonly string[]) =>
  (file: string): boolean =>
    pipe(
      names,
      Arr.some((name) => Str.endsWith(`.${name}`)(file)),
    );

/**
 * @hime5 plover.output-files.text-file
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
): Effect.Effect<readonly TextFile[], PlatformError.PlatformError, Files> =>
  Effect.gen(function* read() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const names = yield* fs.readDirectory(directory, { recursive: true });
    const wanted = pipe(names, Arr.filter(hasExtension(extension)));
    return yield* Effect.forEach(
      wanted,
      (name) => {
        const file = path.join(directory, name);
        return fs.readFileString(file).pipe(Effect.map((text) => ({ file, text })));
      },
      { concurrency: 16 },
    );
  });
