import { Array as Arr, Effect, FileSystem, Path, String as Str } from "effect";
import type { PlatformError } from "effect";

import { BuildError } from "./build-error.ts";

/** @hime5 plover.hidden-maps.extension */
const MAP_EXTENSION = ".map";

/**
 * @hime5 plover.hidden-maps.directory
 * @internal
 */
export const CLIENT_SOURCEMAPS = ["sourcemaps", "client"];

/** @hime5 plover.hidden-maps.move */
interface Move {
  readonly from: string;
  readonly to: string;
}

const isMap = Str.endsWith(MAP_EXTENSION);

const mapsIn = (
  client: string,
): Effect.Effect<readonly string[], PlatformError.PlatformError, FileSystem.FileSystem> =>
  FileSystem.FileSystem.use((fs) => fs.readDirectory(client, { recursive: true })).pipe(
    Effect.map(Arr.filter(isMap)),
  );

const moved = (move: Move): Effect.Effect<void, PlatformError.PlatformError, Files> =>
  Effect.gen(function* move_() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    yield* fs.makeDirectory(path.dirname(move.to), { recursive: true });
    yield* fs.rename(move.from, move.to);
  });

/**
 * @hime5 plover.hidden-maps.files
 * @internal
 */
export type Files = FileSystem.FileSystem | Path.Path;

const noMapsLeft = (
  client: string,
): Effect.Effect<void, BuildError | PlatformError.PlatformError, FileSystem.FileSystem> =>
  Effect.gen(function* left() {
    const maps = yield* mapsIn(client);
    if (Arr.isReadonlyArrayNonEmpty(maps)) {
      return yield* BuildError.make({
        message: `plover keeps source maps out of the static assets, but these are left: ${Arr.join(maps, ", ")}`,
      });
    }
    return yield* Effect.void;
  });

/** @internal */
export const mapsHidden = (
  client: string,
): Effect.Effect<void, BuildError | PlatformError.PlatformError, Files> =>
  Effect.gen(function* hidden() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const target = path.join(path.dirname(client), ...CLIENT_SOURCEMAPS);
    yield* fs.remove(target, { recursive: true, force: true });
    const maps = yield* mapsIn(client);
    const moveOf = (name: string): Move => ({
      from: path.join(client, name),
      to: path.join(target, name),
    });
    const moves = Arr.map(moveOf)(maps);
    yield* Effect.forEach(moves, moved, { concurrency: 1, discard: true });
    yield* noMapsLeft(client);
  });
