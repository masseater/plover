import { Array as Arr, Option, pipe } from "effect";
import type { ESTree } from "vite/rolldown/utils";

import { keyName } from "./parse-source.ts";

/**
 * @hime5 plover.value-imports.value-import
 * @internal
 */
export interface ValueImport {
  readonly name: string;
  readonly exported: string;
  readonly source: string;
}

/** @internal */
export const isValueImport = (statement: ESTree.Node): statement is ESTree.ImportDeclaration =>
  statement.type === "ImportDeclaration" && statement.importKind !== "type";

const exportedName = (specifier: ESTree.ImportDeclarationSpecifier): Option.Option<string> => {
  if (specifier.type === "ImportDefaultSpecifier") {
    return Option.some("default");
  }
  if (specifier.type === "ImportSpecifier" && specifier.importKind !== "type") {
    return keyName(specifier.imported);
  }
  return Option.none();
};

const importsOf = (statement: ESTree.ImportDeclaration): readonly ValueImport[] =>
  pipe(
    statement.specifiers,
    Arr.flatMap((specifier) =>
      pipe(
        exportedName(specifier),
        Option.map((exported) => ({
          name: specifier.local.name,
          exported,
          source: statement.source.value,
        })),
        Option.toArray,
      ),
    ),
  );

/** @internal */
export const valueImports = (program: ESTree.Program): readonly ValueImport[] =>
  pipe(program.body, Arr.filter(isValueImport), Arr.flatMap(importsOf));
