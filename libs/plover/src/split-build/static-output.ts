import { assetHeaders } from "@r_masseater/workers-otel/security-headers";
import { Array as Arr, Effect, FileSystem, Path, pipe } from "effect";
import type { PlatformError, Schema } from "effect";
import type { HttpClient } from "effect/http";

import { APP, exists } from "./app-files.ts";
import { BuildError } from "./build-error.ts";
import { measuredOutput } from "./build-telemetry.ts";
import { iconsWritten } from "./icons.ts";
import { limitProblems } from "./platform-limits.ts";
import type { Asset } from "./platform-limits.ts";
import { withoutTrailingSlash } from "./prerender-paths.ts";
import { prerender } from "./prerender.ts";

/** @hime5 plover.static-output.headers-file */
const HEADERS_FILE = "_headers";

/** @hime5 plover.static-output.not-assets */
const NOT_ASSETS = [HEADERS_FILE, "_redirects", ".assetsignore"];

/** @hime5 plover.static-output.files */
type Files = FileSystem.FileSystem | Path.Path;

/**
 * @hime5 plover.static-output.built-app
 * @internal
 */
export interface BuiltApp {
  readonly root: string;
  readonly worker: string;
  readonly client: string;
  readonly base: string;
}

const headersWritten = (
  client: string,
  base: string,
  page: Readonly<Record<string, string>>,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* headers() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.join(client, HEADERS_FILE);
    if (yield* fs.exists(file)) {
      return;
    }
    const rules = assetHeaders({ page, base: withoutTrailingSlash(base) });
    yield* fs.writeFileString(file, rules);
  });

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

const withinLimits = (
  built: BuiltApp,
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

/** @internal */
export const staticOutput = (
  built: BuiltApp,
): Effect.Effect<
  void,
  BuildError | PlatformError.PlatformError | Schema.SchemaError,
  FileSystem.FileSystem | Path.Path | HttpClient.HttpClient
> =>
  Effect.gen(function* output() {
    if (yield* exists(built.root, APP)) {
      yield* iconsWritten(built.root, built.client);
      const { page } = yield* prerender(built);
      yield* headersWritten(built.client, built.base, page);
    }
    yield* withinLimits(built);
  });
