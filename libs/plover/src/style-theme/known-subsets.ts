import type { Buffer } from "node:buffer";

import type { KnownFace } from "@r_masseater/plover-theme/theme-fonts";
import { Array as Arr, Effect, FileSystem, HashSet, pipe } from "effect";
import type { PlatformError } from "effect";

import { BuildError } from "#/build-error/index.ts";
import type { Files } from "#/build-files/index.ts";

import { fontFileOf } from "./font-packages.ts";
import type { FontSettings } from "./font-settings.ts";
import { charactersIn, fontOf, stretchOf, subsetOf } from "./font-subset.ts";
import { fileNameOf } from "./known-sheet.ts";
import type { KnownFile } from "./known-sheet.ts";

/** @hime5 plover.known-subsets.failure */
type Failure = BuildError | PlatformError.PlatformError;

/** @hime5 plover.known-subsets.wanted */
interface Wanted {
  readonly root: string;
  readonly settings: FontSettings;
  readonly characters: HashSet.HashSet<number>;
}

/** @hime5 plover.known-subsets.subsets */
interface Subsets {
  readonly left: HashSet.HashSet<number>;
  readonly files: readonly KnownFile[];
}

const lostCharacters = (specifier: string, lost: HashSet.HashSet<number>): BuildError =>
  BuildError.make({
    message: `plover made a subset of ${specifier} that lacks ${pipe(
      Arr.fromIterable(lost),
      Arr.map((character) => String.fromCodePoint(character)),
      Arr.join(" "),
    )}, which the font has. Report this to plover with the character.`,
  });

const sourceOf = Effect.fnUntraced(function* sourceOf(
  root: string,
  specifier: string,
): Effect.fn.Return<Buffer, Failure, Files> {
  const fs = yield* FileSystem.FileSystem;
  const found = yield* fontFileOf(root)(specifier);
  const file = yield* Effect.fromOption(found).pipe(
    Effect.mapError(() =>
      BuildError.make({
        message: `The installed font package has no ${specifier}, which plover makes the subset from. Install the version of the package that plover names in its peer dependencies.`,
      }),
    ),
  );
  const bytes = yield* fs.readFile(file);
  return yield* fontOf(bytes);
});

const subsetFrom = (
  { root, settings }: Wanted,
  face: KnownFace,
): ((state: Subsets, specifier: string) => Effect.Effect<Subsets, Failure, Files>) =>
  Effect.fnUntraced(function* subset(
    state: Subsets,
    specifier: string,
  ): Effect.fn.Return<Subsets, Failure, Files> {
    const source = yield* sourceOf(root, specifier);
    const characters = HashSet.intersection(state.left, charactersIn(source));
    if (HashSet.isEmpty(characters)) {
      return state;
    }
    const font = yield* subsetOf(source, characters, settings).pipe(
      Effect.mapError(({ message }) =>
        BuildError.make({ message: `plover cannot make a subset of ${specifier}: ${message}` }),
      ),
    );
    const lost = HashSet.difference(characters, charactersIn(font));
    if (!HashSet.isEmpty(lost)) {
      return yield* lostCharacters(specifier, lost);
    }
    const file = yield* fileNameOf(face, font);
    return {
      left: HashSet.difference(state.left, characters),
      files: Arr.append(state.files, { face, file, font, stretch: stretchOf(font), characters }),
    };
  });

/** @internal */
export const subsetsOf =
  (wanted: Wanted) =>
  (face: KnownFace): Effect.Effect<readonly KnownFile[], Failure, Files> =>
    Effect.reduce(
      face.files,
      (): Subsets => ({ left: wanted.characters, files: [] }),
      subsetFrom(wanted, face),
    ).pipe(Effect.map(({ files }) => files));
