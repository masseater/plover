import { Array as Arr, pipe } from "effect";
import { Visitor } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import { importedAs, namedCalls, valueImports } from "#/parse-source/index.ts";
import type { NamedCall, ValueImport } from "#/parse-source/index.ts";

/** @hime5 plover.page-imports.plover */
const PLOVER = "@r_masseater/plover";

/** @hime5 plover.page-imports.page-maker */
const PAGE_MAKER = "page";

/**
 * @hime5 plover.page-imports.split
 * @internal
 */
export interface Split {
  readonly pages: readonly ValueImport[];
  readonly uses: readonly NamedCall[];
}

const namedPlainly = (program: ESTree.Program): ReadonlySet<number> => {
  const found = new Set<number>();
  new Visitor({
    Property: ({ key, computed, shorthand }): void => {
      if (!computed && !shorthand) {
        found.add(key.start);
      }
    },
    MemberExpression: ({ property, computed }): void => {
      if (!computed) {
        found.add(property.start);
      }
    },
    ImportDeclaration: ({ specifiers }): void => {
      for (const { local, ...specifier } of specifiers) {
        found.add(local.start);
        if (specifier.type === "ImportSpecifier") {
          found.add(specifier.imported.start);
        }
      }
    },
  }).visit(program);
  return found;
};

const namesUsedElsewhere = (
  program: ESTree.Program,
  uses: readonly NamedCall[],
): ReadonlySet<string> => {
  const expected = new Set([
    ...namedPlainly(program),
    ...pipe(
      uses,
      Arr.map(({ start }) => start),
    ),
  ]);
  const found = new Set<string>();
  new Visitor({
    Identifier: ({ name, start }): void => {
      if (!expected.has(start)) {
        found.add(name);
      }
    },
  }).visit(program);
  return found;
};

const namesIn = (named: readonly Readonly<{ name: string }>[]): ReadonlySet<string> =>
  new Set(
    pipe(
      named,
      Arr.map(({ name }) => name),
    ),
  );

/** @internal */
export const splitOf = (program: ESTree.Program): Split => {
  const imports = valueImports(program);
  const makers = importedAs(imports, PLOVER, PAGE_MAKER);
  const uses = namedCalls(program, makers);
  const used = namesIn(uses);
  const elsewhere = namesUsedElsewhere(program, uses);
  const pages = pipe(
    imports,
    Arr.filter(({ name }) => used.has(name) && !elsewhere.has(name)),
  );
  const split = namesIn(pages);
  return {
    pages,
    uses: pipe(
      uses,
      Arr.filter(({ name }) => split.has(name)),
    ),
  };
};
