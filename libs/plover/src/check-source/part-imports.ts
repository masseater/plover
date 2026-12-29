import { THEMED_PARTS } from "@r_masseater/plover-ui/themed-parts.ts";
import { Array as Arr, Option, String as Str, pipe } from "effect";
import type { ESTree } from "vite/rolldown/utils";

import { keyName } from "#/parse-source/index.ts";

/** @hime5 plover.part-imports.blocked-modules */
const BLOCKED_MODULES = ["@r_masseater/react-ui", "class-variance-authority"] as const;

/** @hime5 plover.part-imports.part-modules */
const PART_MODULES: ReadonlySet<string> = new Set(["effect/ui/kit", "@r_masseater/dorvelin"]);

/** @hime5 plover.part-imports.themed */
const THEMED: ReadonlySet<string> = new Set(THEMED_PARTS);

const isBlocked = (source: string): boolean =>
  pipe(
    BLOCKED_MODULES,
    Arr.some((blocked) => source === blocked || Str.startsWith(`${blocked}/`)(source)),
  );

/**
 * @hime5 plover.part-imports.loading
 * @internal
 */
export type Loading =
  | ESTree.ImportDeclaration
  | ESTree.ExportNamedDeclaration
  | ESTree.ExportAllDeclaration
  | ESTree.ImportExpression;

/** @hime5 plover.part-imports.specifier */
type Specifier = ESTree.ImportDeclarationSpecifier | ESTree.ExportSpecifier;

const takenBy = (specifier: Specifier): Option.Option<string> => {
  if (specifier.type === "ImportSpecifier") {
    return keyName(specifier.imported);
  }
  if (specifier.type === "ExportSpecifier") {
    return keyName(specifier.local);
  }
  return Option.none();
};

const takesPart = (node: Loading): boolean => {
  if (node.type !== "ImportDeclaration" && node.type !== "ExportNamedDeclaration") {
    return true;
  }
  return pipe(
    Arr.fromIterable<Specifier>(node.specifiers),
    Arr.some((specifier) =>
      Option.match(takenBy(specifier), {
        onNone: () => true,
        onSome: (name) => THEMED.has(name),
      }),
    ),
  );
};

/** @internal */
export const bypassesTheme = (node: Loading, source: string): boolean =>
  isBlocked(source) || (PART_MODULES.has(source) && takesPart(node));
