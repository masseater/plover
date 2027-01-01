import { contrastProblems } from "@r_masseater/plover-theme/define-theme";
import type { Theme } from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, Effect } from "effect";
import type { Path } from "effect";

import { THEME } from "#/app-files/index.ts";
import { BuildError } from "#/build-error/index.ts";
import { siteOf } from "#/declare-site/index.ts";
import type { Declared } from "#/declare-site/index.ts";

import { fontsInstalled } from "./font-packages.ts";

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
  declared: Declared,
): Effect.Effect<Theme, BuildError, Path.Path> =>
  Effect.gen(function* load() {
    const site = yield* siteOf(declared);
    const theme = yield* checked(site.theme);
    yield* fontsInstalled(root, theme);
    return theme;
  });
