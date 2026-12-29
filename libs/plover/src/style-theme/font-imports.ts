import type { Theme } from "@r_masseater/plover-theme/define-theme";
import { fontSlices } from "@r_masseater/plover-theme/theme-fonts";
import { Array as Arr, Effect, pipe } from "effect";
import type { Path } from "effect";

import { fontFileOf } from "./font-packages.ts";

/** @internal */
export const fontImports = (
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
