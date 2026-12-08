import { Array as Arr, Effect, FileSystem, Path, pipe } from "effect";
import type { PlatformError } from "effect";

/** @internal */
export const SOURCE = "src";

/** @internal */
export const TYPES = "src/app/generated/plover.ts";

/** @internal */
export const ENTRY = "src/app/entry.server.ts";

/** @internal */
export const APP = "src/app/app.ts";

/** @internal */
export const STYLES = "src/app/styles.css";

/** @internal */
export const CLIENT_ENTRY = "virtual:plover/client";

/** @internal */
export const rootFile =
  (root: string, file: string) =>
  (path: Path.Path): string =>
    path.join(root, file);

/** @internal */
export const exists = (
  root: string,
  file: string,
): Effect.Effect<boolean, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* found() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    return yield* fs.exists(rootFile(root, file)(path));
  });

/** @internal */
export const asId = (file: string): string => `/${file}`;

/** @internal */
export const presentIds = (file: string, present: boolean): readonly string[] =>
  pipe(
    [asId(file)],
    Arr.filter(() => present),
  );
