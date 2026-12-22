import { createRequire } from "node:module";

import { contrastProblems, fontPackages, themeVariables } from "@r_masseater/plover-theme/index.ts";
import type { Theme } from "@r_masseater/plover-theme/index.ts";
import { exactRegex } from "@rolldown/pluginutils";
import { Array as Arr, Effect, FileSystem, Option, Path, Predicate, pipe } from "effect";
import type { Plugin } from "vite-plus";
import { runnerImport } from "vite-plus";

import { nodeServices } from "#/node-services.ts";
import { PACKAGE_URL } from "#/package-url.ts";

import { THEME, THEME_SHEET } from "./app-files.ts";
import { BuildError } from "./build-error.ts";

/** @hime5 plover.theme-sheet.resolved */
const RESOLVED = `\0${THEME_SHEET}`;

/** @hime5 plover.theme-sheet.kit-sheet */
const KIT_SHEET = new URL("./src/design-system/kit.css", PACKAGE_URL);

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

const fontImports = (theme: Theme): readonly string[] => {
  const required = createRequire(import.meta.url);
  return pipe(
    fontPackages(theme),
    Arr.map((name) => `@import "${required.resolve(name)}";`),
  );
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
export const themeSheetOf = (
  root: string,
  watched: (file: string) => void,
): Effect.Effect<string, BuildError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* sheet() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const kitFile = yield* path.fromFileUrl(KIT_SHEET).pipe(Effect.orDie);
    const kit = yield* fs.readFileString(kitFile).pipe(Effect.orDie);
    const loaded = yield* Effect.promise(() => runnerImport(path.join(root, THEME)));
    for (const file of loaded.dependencies) {
      watched(file);
    }
    const found = yield* Effect.fromOption(themeOf(loaded.module)).pipe(Effect.mapError(missing));
    const theme = yield* checked(found);
    return Arr.join([...fontImports(theme), themeVariables(theme), kit], "\n");
  });

/** @internal */
export const themeSheet = (): Plugin => ({
  name: "plover:theme",
  resolveId: {
    filter: { id: [exactRegex(THEME_SHEET)] },
    handler: (): string => RESOLVED,
  },
  load: {
    filter: { id: [exactRegex(RESOLVED)] },
    handler(): Promise<string> {
      return Effect.runPromise(
        themeSheetOf(this.environment.config.root, (file) => {
          this.addWatchFile(file);
        }).pipe(
          Effect.catchTag("BuildError", ({ message }) => Effect.sync(() => this.error(message))),
          Effect.provide(nodeServices),
        ),
      );
    },
  },
});
