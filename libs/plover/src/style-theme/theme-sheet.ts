import { themeVariables } from "@r_masseater/plover-theme/theme-css";
import { exactRegex } from "@rolldown/pluginutils";
import { Array as Arr, Effect, Function } from "effect";
import type { FileSystem, Path } from "effect";
import type { Plugin } from "vite-plus";

import { THEME_SHEET } from "#/app-files/index.ts";
import type { BuildError } from "#/build-error/index.ts";
import { nodeServices } from "#/node-services.ts";

import { appTheme } from "./app-theme.ts";
import { fontImports } from "./font-imports.ts";
import { kitSheet } from "./kit-sheet.ts";

/** @hime5 plover.theme-sheet.resolved */
const RESOLVED = `\0${THEME_SHEET}`;

/** @hime5 plover.theme-sheet.linked */
const LINKED = `${RESOLVED}?direct`;

/** @internal */
export const themeSheetOf = (
  root: string,
  watched: (file: string) => void,
): Effect.Effect<string, BuildError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* sheet() {
    const kit = yield* kitSheet;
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
