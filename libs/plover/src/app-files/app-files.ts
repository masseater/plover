import { Array as Arr, Effect, FileSystem, Path, pipe } from "effect";
import type { PlatformError } from "effect";

import { viteId } from "./vite-id.ts";

/**
 * @hime5 plover.app-files.source
 * @internal
 */
export const SOURCE = "src";

/**
 * @hime5 plover.app-files.types
 * @internal
 */
export const TYPES = "src/generated/plover.ts";

/**
 * @hime5 plover.app-files.site-types
 * @internal
 */
export const SITE_TYPES = "node_modules/.plover/site-config.d.ts";

/**
 * @hime5 plover.app-files.entry
 * @internal
 */
export const ENTRY = "src/entry.server.ts";

/**
 * @hime5 plover.app-files.worker-entry
 * @internal
 */
export const WORKER_ENTRY = "virtual:plover/worker";

/**
 * @hime5 plover.app-files.app
 * @internal
 */
export const APP = "src/app.ts";

/**
 * @hime5 plover.app-files.theme
 * @internal
 */
export const THEME = "src/theme.ts";

/**
 * @hime5 plover.app-files.theme-sheet
 * @internal
 */
export const THEME_SHEET = "virtual:plover/theme.css";

/**
 * @hime5 plover.app-files.theme-sheet-url
 * @internal
 */
export const THEME_SHEET_URL = `/@id/__x00__${THEME_SHEET}`;

/**
 * @hime5 plover.app-files.client-entry
 * @internal
 */
export const CLIENT_ENTRY = "virtual:plover/client";

/**
 * @hime5 plover.app-files.page-id
 * @internal
 */
export const PAGE_ID = "plover:page/";

/** @internal */
export const rootFile =
  (root: string, file: string) =>
  (path: Path.Path): string =>
    viteId(path.join(root, file));

/** @internal */
export const exists = (
  root: string,
  file: string,
): Effect.Effect<boolean, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* found() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    return yield* fs.exists(rootFile(root, file)(path));
  });

/** @internal */
export const asId = (file: string): string => `/${file}`;

/** @internal */
export const presentIds = (file: string, present: boolean): readonly string[] =>
  pipe(
    [asId(file)],
    Arr.filter(() => present),
  );
