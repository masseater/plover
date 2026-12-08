import { Array as Arr, Effect, FileSystem, Path, pipe } from "effect";
import type { PlatformError } from "effect";

import { BuildError } from "./build-error.ts";

/** @hime5 plover.stack-settings.stack */
const STACK = "alchemy.run.ts";

/** @hime5 plover.stack-settings.direct */
const DIRECT = [/\bWebsite\.Vite\s*\(/u, /\bWebsite\.StaticSite\s*\(/u];

/** @internal */
export const stackProblems = (source: string): readonly string[] =>
  pipe(
    DIRECT,
    Arr.filter((pattern) => pattern.test(source)),
    Arr.map(
      () =>
        `${STACK} deploys the app without plover's settings: its compatibility date and flags, notFoundHandling: "404-page" and Workers Traces. Deploy it with website from @masseater.dev/plover/stack.`,
    ),
    Arr.dedupe,
  );

/** @internal */
export const stackChecked = (
  root: string,
): Effect.Effect<
  void,
  BuildError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* checked() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.join(root, STACK);
    if (!(yield* fs.exists(file))) {
      return yield* Effect.void;
    }
    const source = yield* fs.readFileString(file);
    const problems = stackProblems(source);
    if (Arr.isReadonlyArrayNonEmpty(problems)) {
      return yield* BuildError.make({ message: Arr.join(problems, "\n") });
    }
    return yield* Effect.void;
  });
