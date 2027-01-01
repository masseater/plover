import { findPackageJSON } from "node:module";

import type { Theme } from "@r_masseater/plover-theme/define-theme";
import { fontPackages } from "@r_masseater/plover-theme/theme-fonts";
import { Array as Arr, Effect, Option, Path, String as Str, pipe } from "effect";

import { THEME } from "#/app-files/index.ts";
import { BuildError } from "#/build-error/index.ts";

/** @hime5 plover.font-packages.scope */
const SCOPE = "@";

/** @hime5 plover.font-packages.name-parts */
const NAME_PARTS = { scoped: 2, plain: 1 } as const;

const namePartsOf = (specifier: string): number => {
  if (Str.startsWith(SCOPE)(specifier)) {
    return NAME_PARTS.scoped;
  }
  return NAME_PARTS.plain;
};

const packageDirectory = (
  root: string,
  name: string,
): Effect.Effect<Option.Option<string>, never, Path.Path> =>
  Effect.gen(function* directory() {
    const path = yield* Path.Path;
    const app = yield* path.toFileUrl(path.join(root, "package.json")).pipe(Effect.orDie);
    return pipe(
      Option.liftThrowable(() => findPackageJSON(name, app))(),
      Option.flatMap(Option.fromUndefinedOr),
      Option.map(path.dirname),
    );
  });

/** @internal */
export const fontFileOf =
  (root: string) =>
  (specifier: string): Effect.Effect<Option.Option<string>, never, Path.Path> =>
    Effect.gen(function* file() {
      const path = yield* Path.Path;
      const [name, rest] = Arr.splitAt(Str.split(specifier, "/"), namePartsOf(specifier));
      const directory = yield* packageDirectory(root, Arr.join(name, "/"));
      return pipe(
        directory,
        Option.map((found) => path.join(found, ...rest)),
      );
    });

/** @internal */
export const fontsInstalled = (
  root: string,
  theme: Theme,
): Effect.Effect<void, BuildError, Path.Path> =>
  Effect.gen(function* installed() {
    const found = yield* Effect.forEach(
      fontPackages(theme),
      (name) =>
        packageDirectory(root, name).pipe(
          Effect.map((directory) =>
            pipe(
              [name],
              Arr.filter(() => Option.isNone(directory)),
            ),
          ),
        ),
      { concurrency: "unbounded" },
    );
    const missing = Arr.flatten(found);
    if (Arr.isReadonlyArrayNonEmpty(missing)) {
      return yield* BuildError.make({
        message: `${THEME} [plover/theme/fonts] The theme picks fonts whose packages the app has not installed. Run: vp add -D ${Arr.join(missing, " ")}`,
      });
    }
    return yield* Effect.void;
  });
