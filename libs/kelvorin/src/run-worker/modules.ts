import type { Module } from "@alchemy.run/cloudflare-runtime/core/RuntimeWorker";
import { Array as Arr, Effect, FileSystem, Path, pipe } from "effect";

/** @hime5 kelvorin.modules.extensions */
const EXTENSIONS: readonly string[] = [".js", ".mjs"];

/** @stability experimental */
export const modulesIn = Effect.fn(function* modulesIn(directory: string, main: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* fs.readDirectory(directory, { recursive: true });
  const others = pipe(
    files,
    Arr.filter((file) => file !== main && Arr.contains(EXTENSIONS, path.extname(file))),
  );
  return yield* Effect.forEach(
    [main, ...others],
    (name) =>
      fs
        .readFileString(path.join(directory, name))
        .pipe(Effect.map((content): Module => ({ name, type: "ESModule", content }))),
    { concurrency: 1 },
  );
});
