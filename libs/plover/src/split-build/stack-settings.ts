import { Array as Arr, Effect, FileSystem, Path } from "effect";
import type { PlatformError } from "effect";
import { Visitor, parseSync as parseModule } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import { BuildError } from "./build-error.ts";

/** @hime5 plover.stack-settings.stack */
const STACK = "alchemy.run.ts";

/** @hime5 plover.stack-settings.direct-methods */
const DIRECT_METHODS = new Set(["Vite", "StaticSite"]);

const isDirectWebsiteCall = (node: ESTree.CallExpression): boolean =>
  node.callee.type === "MemberExpression" &&
  !node.callee.computed &&
  node.callee.object.type === "Identifier" &&
  node.callee.object.name === "Website" &&
  node.callee.property.type === "Identifier" &&
  DIRECT_METHODS.has(node.callee.property.name);

/** @internal */
export const stackProblems = (source: string): readonly string[] => {
  const matches: boolean[] = [];
  const parsed = parseModule(STACK, source, { lang: "ts", sourceType: "module" });
  new Visitor({
    CallExpression: (node): void => {
      if (isDirectWebsiteCall(node)) {
        matches.push(true);
      }
    },
  }).visit(parsed.program);
  if (Arr.isReadonlyArrayNonEmpty(matches)) {
    return [
      `${STACK} deploys the app without plover's settings: its compatibility date and flags, notFoundHandling: "404-page" and Workers Traces. Deploy it with website from @masseater.dev/plover/stack.`,
    ];
  }
  return [];
};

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
