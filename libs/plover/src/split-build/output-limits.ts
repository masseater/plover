import { Array as Arr, Effect, FileSystem, Path, pipe } from "effect";
import type { PlatformError } from "effect";

import { BuildError } from "./build-error.ts";
import { measuredOutput } from "./build-telemetry.ts";
import { HEADERS_FILE } from "./headers-file.ts";
import { limitProblems } from "./platform-limits.ts";
import type { Asset } from "./platform-limits.ts";

/** @hime5 plover.output-limits.not-assets */
const NOT_ASSETS = [HEADERS_FILE, "_redirects", ".assetsignore"];

/** @hime5 plover.output-limits.files */
type Files = FileSystem.FileSystem | Path.Path;

/** @hime5 plover.output-limits.output-directories */
interface OutputDirectories {
  readonly client: string;
  readonly worker: string;
}

const filesIn = (
  directory: string,
): Effect.Effect<readonly Asset[], PlatformError.PlatformError, Files> =>
  Effect.gen(function* files() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const names = yield* fs.readDirectory(directory, { recursive: true });
    const sized = (name: string): Effect.Effect<readonly Asset[], PlatformError.PlatformError> =>
      fs
        .stat(path.join(directory, name))
        .pipe(
          Effect.map((info) =>
            Arr.filter([{ path: name, bytes: Number(info.size) }], () => info.type === "File"),
          ),
        );
    const all = yield* Effect.forEach(names, sized, { concurrency: 1 });
    return Arr.flatten(all);
  });

const headersOf = (client: string): Effect.Effect<string, PlatformError.PlatformError, Files> =>
  Effect.gen(function* headers() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.join(client, HEADERS_FILE);
    if (!(yield* fs.exists(file))) {
      return "";
    }
    return yield* fs.readFileString(file);
  });

/** @internal */
export const withinLimits = (
  built: OutputDirectories,
): Effect.Effect<void, BuildError | PlatformError.PlatformError, Files> =>
  Effect.gen(function* limits() {
    const path = yield* Path.Path;
    const client = yield* filesIn(built.client);
    const worker = yield* filesIn(path.dirname(built.worker));
    yield* measuredOutput(client, worker);
    const isAsset = (asset: Asset): boolean => !Arr.contains(NOT_ASSETS, path.basename(asset.path));
    const problems = limitProblems({
      assets: pipe(client, Arr.filter(isAsset)),
      headers: yield* headersOf(built.client),
      worker,
    });
    if (Arr.isReadonlyArrayNonEmpty(problems)) {
      return yield* BuildError.make({ message: Arr.join(problems, "\n") });
    }
    return yield* Effect.void;
  });
