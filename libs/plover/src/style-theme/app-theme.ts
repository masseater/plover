import { contrastProblems } from "@r_masseater/plover-theme/define-theme";
import type { Theme } from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, Effect, Option, Path, Predicate } from "effect";
import { runnerImport } from "vite-plus";

import { THEME } from "#/app-files/index.ts";
import { BuildError } from "#/build-error/index.ts";

import { fontsInstalled } from "./font-packages.ts";

const isTheme = (value: unknown): value is Theme =>
  Predicate.hasProperty(value, "colorScheme") &&
  Predicate.hasProperty(value, "tones") &&
  Predicate.hasProperty(value, "series");

const themeOf = (module: unknown): Option.Option<Theme> => {
  if (Predicate.hasProperty(module, "theme") && isTheme(module.theme)) {
    return Option.some(module.theme);
  }
  return Option.none();
};

const missing = (): BuildError =>
  BuildError.make({
    message: `${THEME} [plover/theme/missing] The app exports no theme. Export const theme = defineTheme({ ... }) from ${THEME} and pass it to pages as theme.`,
  });

const checked = (theme: Theme): Effect.Effect<Theme, BuildError> => {
  const problems = contrastProblems(theme);
  if (Arr.isReadonlyArrayNonEmpty(problems)) {
    return Effect.fail(
      BuildError.make({
        message: `${THEME} [plover/theme/contrast] Colors below WCAG 2.2 AA: ${Arr.join(problems, "; ")}. Raise the contrast of each pair.`,
      }),
    );
  }
  return Effect.succeed(theme);
};

/** @internal */
export const appTheme = (
  root: string,
  watched: (file: string) => void,
): Effect.Effect<Theme, BuildError, Path.Path> =>
  Effect.gen(function* load() {
    const path = yield* Path.Path;
    const entry = path.join(root, THEME);
    const loaded = yield* Effect.promise(() => runnerImport(entry));
    for (const file of [entry, ...loaded.dependencies]) {
      watched(file);
    }
    const found = yield* Effect.fromOption(themeOf(loaded.module)).pipe(Effect.mapError(missing));
    const theme = yield* checked(found);
    yield* fontsInstalled(root, theme);
    return theme;
  });
