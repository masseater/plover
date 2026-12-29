import { Array as Arr, Option, pipe } from "effect";
import { Visitor } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import { keyName } from "#/parse-source/index.ts";

/** @hime5 plover.page-imports.plover */
const PLOVER = "@r_masseater/plover";

/** @hime5 plover.page-imports.page-maker */
const PAGE_MAKER = "page";

/**
 * @hime5 plover.page-imports.page-import
 * @internal
 */
export interface PageImport {
  readonly name: string;
  readonly exported: string;
  readonly source: string;
}

/**
 * @hime5 plover.page-imports.page-use
 * @internal
 */
export interface PageUse {
  readonly name: string;
  readonly start: number;
  readonly end: number;
}

/**
 * @hime5 plover.page-imports.split
 * @internal
 */
export interface Split {
  readonly pages: readonly PageImport[];
  readonly uses: readonly PageUse[];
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

const importsOf = (statement: ESTree.ImportDeclaration): readonly PageImport[] =>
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

const pageMakers = (imports: readonly PageImport[]): ReadonlySet<string> =>
  new Set(
    pipe(
      imports,
      Arr.filter(({ source, exported }) => source === PLOVER && exported === PAGE_MAKER),
      Arr.map(({ name }) => name),
    ),
  );

const pageUses = (program: ESTree.Program, makers: ReadonlySet<string>): readonly PageUse[] => {
  const found: PageUse[] = [];
  new Visitor({
    CallExpression: ({ callee, arguments: given }): void => {
      for (const first of Option.toArray(Arr.head(given))) {
        if (
          callee.type === "Identifier" &&
          makers.has(callee.name) &&
          first.type === "Identifier"
        ) {
          found.push({ name: first.name, start: first.start, end: first.end });
        }
      }
    },
  }).visit(program);
  return found;
};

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
  uses: readonly PageUse[],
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
  const imports = pipe(program.body, Arr.filter(isValueImport), Arr.flatMap(importsOf));
  const uses = pageUses(program, pageMakers(imports));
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
