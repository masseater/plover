import { fontSlices, themeVariables } from "@r_masseater/plover-theme/index.ts";
import type { Theme } from "@r_masseater/plover-theme/index.ts";
import { exactRegex } from "@rolldown/pluginutils";
import { Array as Arr, Effect, FileSystem, Function, Path, pipe } from "effect";
import type { Plugin } from "vite-plus";

import { THEME_SHEET } from "#/app-files/index.ts";
import type { BuildError } from "#/build-error/index.ts";
import { nodeServices } from "#/node-services.ts";
import { PACKAGE_URL } from "#/package-url.ts";

import { appTheme } from "./app-theme.ts";
import { fontFileOf } from "./font-packages.ts";

/** @hime5 plover.theme-sheet.resolved */
const RESOLVED = `\0${THEME_SHEET}`;

/** @hime5 plover.theme-sheet.linked */
const LINKED = `${RESOLVED}?direct`;

/** @hime5 plover.theme-sheet.kit-sheet */
const KIT_SHEET = new URL("./src/design-system/kit.css", PACKAGE_URL);

const fontImports = (
  root: string,
  theme: Theme,
): Effect.Effect<readonly string[], never, Path.Path> =>
  Effect.forEach(fontSlices(theme), fontFileOf(root), { concurrency: "unbounded" }).pipe(
    Effect.map((files) =>
      pipe(
        Arr.getSomes(files),
        Arr.map((file) => `@import "${file}";`),
      ),
    ),
  );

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
    const theme = yield* appTheme(root, watched);
    const slices = yield* fontImports(root, theme);
    return Arr.join([...slices, themeVariables(theme), kit], "\n");
  });

/** @internal */
export const themeSheet = (seen: (file: string) => void = Function.constVoid): Plugin => ({
  name: "plover:theme",
  resolveId: {
    filter: { id: [exactRegex(THEME_SHEET)] },
    handler: (): string => RESOLVED,
  },
  load: {
    filter: { id: [exactRegex(RESOLVED), exactRegex(LINKED)] },
    handler(): Promise<string> {
      return Effect.runPromise(
        themeSheetOf(this.environment.config.root, (file) => {
          this.addWatchFile(file);
          seen(file);
        }).pipe(
          Effect.catchTag("BuildError", ({ message }) => Effect.sync(() => this.error(message))),
          Effect.provide(nodeServices),
        ),
      );
    },
  },
});
