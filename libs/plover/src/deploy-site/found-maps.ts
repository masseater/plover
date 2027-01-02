import type { SourceServices } from "@alchemy.run/cloudflare/Workers/Source";
import { clientMapKey } from "@r_masseater/plover-render/source-maps";
import type { Stack } from "alchemy/Stack";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Path,
  Record as Rec,
  String as Str,
} from "effect";
import type { PlatformError } from "effect";
import { Digest } from "effect/crypto";

import { DIST } from "#/build-files/index.ts";
import { CLIENT_SOURCEMAPS } from "#/check-output/index.ts";

import type { ClientSourceMapsProps } from "./client-source-maps.ts";
import { SourceMapsFailure } from "./client-source-maps.ts";
import { rebuilt } from "./rebuilt.ts";

/** @hime5 plover.found-maps.map-extension */
const MAP_EXTENSION = ".map";

/** @hime5 plover.found-maps.current-directory */
const CURRENT_DIRECTORY = ".";

/** @hime5 plover.found-maps.concurrency */
const CONCURRENCY = 8;

/**
 * @hime5 plover.found-maps.files
 * @internal
 */
export type Files = FileSystem.FileSystem | Path.Path | Digest.Digest;

/** @hime5 plover.found-maps.listed */
interface Listed {
  readonly key: string;
  readonly hash: string;
  readonly file: string;
}

/**
 * @hime5 plover.found-maps.found
 * @internal
 */
export interface Found {
  readonly listed: Readonly<Record<string, string>>;
  readonly files: Readonly<Record<string, string>>;
}

const rootOf = (input: ClientSourceMapsProps): string =>
  Option.fromUndefinedOr(input.props.vite).pipe(
    Option.flatMap(({ rootDir }) => Option.fromUndefinedOr(rootDir)),
    Option.getOrElse(() => CURRENT_DIRECTORY),
  );

const keyOf = (base: string, name: string): string => {
  const location = Str.replaceAll("\\", "/")(name);
  const script = Str.takeLeft(location.length - MAP_EXTENSION.length)(location);
  return Option.getOrElse(clientMapKey(base, script), () => location);
};

const hashedIn = (
  directory: string,
  base: string,
): ((name: string) => Effect.Effect<Listed, PlatformError.PlatformError, Files>) =>
  Effect.fnUntraced(function* hashed(
    name: string,
  ): Effect.fn.Return<Listed, PlatformError.PlatformError, Files> {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const digest = yield* Digest.Digest;
    const file = path.join(directory, name);
    const bytes = yield* fs.readFile(file);
    const hash = yield* digest.digestHex(Digest.sha256, bytes);
    return { key: keyOf(base, name), hash, file };
  });

const listedIn = Effect.fnUntraced(function* listedIn(
  directory: string,
  base: string,
): Effect.fn.Return<readonly Listed[], PlatformError.PlatformError, Files> {
  const fs = yield* FileSystem.FileSystem;
  const present = yield* fs.exists(directory);
  if (!present) {
    return [];
  }
  const names = yield* fs.readDirectory(directory, { recursive: true });
  const maps = Arr.filter<string>(Str.endsWith(MAP_EXTENSION))(names);
  return yield* Effect.forEach(maps, hashedIn(directory, base), { concurrency: CONCURRENCY });
});

/** @internal */
export const foundIn = Effect.fnUntraced(function* foundIn(
  input: ClientSourceMapsProps,
): Effect.fn.Return<Found, PlatformError.PlatformError, Files> {
  const path = yield* Path.Path;
  const directory = path.resolve(rootOf(input), DIST, ...CLIENT_SOURCEMAPS);
  const listed = yield* listedIn(directory, input.base);
  return {
    listed: Rec.fromEntries(
      Arr.map(({ key, hash }: Listed): [string, string] => [key, hash])(listed),
    ),
    files: Rec.fromEntries(
      Arr.map(({ key, file }: Listed): [string, string] => [key, file])(listed),
    ),
  };
});

/** @internal */
export const rebuiltFound = (
  input: ClientSourceMapsProps,
  fqn: string,
): Effect.Effect<
  Found,
  SourceMapsFailure | PlatformError.PlatformError,
  Files | SourceServices | Stack
> =>
  rebuilt(input, fqn).pipe(
    Effect.andThen(foundIn(input)),
    Effect.filterOrFail(
      ({ listed }) => !Rec.isEmptyRecord(listed),
      () =>
        SourceMapsFailure.make({
          message: `Rebuilding ${input.worker.name} left no source maps in ${DIST}/${Arr.join(CLIENT_SOURCEMAPS, "/")}.`,
        }),
    ),
  );
