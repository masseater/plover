import { Array as Arr, Effect, FileSystem, Path, pipe } from "effect";

import { ACT_SUFFIX } from "./act-helpers.ts";
import { SOURCE } from "./app-files.ts";
import { SHEETS } from "./theme-findings.ts";

/** @internal */
export const handWrittenSheets = (
  root: string,
): Effect.Effect<readonly string[], never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* sheets() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const source = path.join(root, SOURCE);
    const files = yield* fs
      .readDirectory(source, { recursive: true })
      .pipe(Effect.orElseSucceed((): readonly string[] => []));
    const known: ReadonlySet<string> = new Set(files);
    const ofAct = (file: string): boolean => {
      const { dir, name } = path.parse(file);
      return known.has(path.join(dir, `${name}${ACT_SUFFIX}`));
    };
    return pipe(
      files,
      Arr.filter((file) => SHEETS.has(path.extname(file))),
      Arr.filter((file) => !ofAct(file)),
      Arr.map((file) => path.join(SOURCE, file)),
    );
  });
