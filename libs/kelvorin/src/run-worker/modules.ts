import type { Module } from "@alchemy.run/cloudflare-runtime/core/RuntimeWorker";
import { SCRIPT_EXTENSION } from "@r_masseater/glossary";
import { Array as Arr, Effect, FileSystem, Path, pipe } from "effect";

const EXTENSIONS: readonly string[] = [SCRIPT_EXTENSION.js, SCRIPT_EXTENSION.mjs];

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
