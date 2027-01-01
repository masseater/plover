import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import { RolldownMagicString } from "vite/rolldown";
import type { ESTree } from "vite/rolldown/utils";

import { PAGE_ID } from "#/app-files/index.ts";
import { isValueImport, parseSource } from "#/parse-source/index.ts";
import type { ValueImport } from "#/parse-source/index.ts";
import { literal } from "#/write-modules/index.ts";
import type { Code } from "#/write-modules/index.ts";

import { splitOf } from "./page-imports.ts";
import type { Split } from "./page-imports.ts";

/**
 * @hime5 plover.split-source.written
 * @internal
 */
export interface Written {
  readonly code: string;
  readonly map: string;
}

/** @hime5 plover.split-source.maker */
const MAKER = "ploverDeferredPage";

/** @hime5 plover.split-source.maker-import */
const MAKER_IMPORT = `import { deferredPage as ${MAKER} } from "@r_masseater/plover";\n`;

const fetched = (name: string): string =>
  `${MAKER}("${name}", () => import("${PAGE_ID}${name}").then(({ page }) => page))`;

const bundled = (name: string): string => `${MAKER}("${name}", () => Promise.resolve(${name}))`;

/** @hime5 plover.split-pages.specifier */
type Specifier = ESTree.ImportDeclarationSpecifier;

const isNamed = ({ type }: Specifier): boolean => type === "ImportSpecifier";

const braced = (names: readonly string[]): readonly string[] =>
  Arr.match(names, {
    onEmpty: () => [],
    onNonEmpty: (some) => [`{ ${pipe(some, Arr.join(", "))} }`],
  });

const keptImport = (
  code: string,
  { source }: ESTree.ImportDeclaration,
  kept: readonly Specifier[],
): string => {
  const textOf = ({ start, end }: Pick<Specifier, "start" | "end">): string =>
    pipe(code, Str.slice(start, end));
  const whole = pipe(
    kept,
    Arr.filter((specifier) => !isNamed(specifier)),
    Arr.map(textOf),
  );
  const named = pipe(kept, Arr.filter(isNamed), Arr.map(textOf));
  const clause = pipe([...whole, ...braced(named)], Arr.join(", "));
  return `import ${clause} from ${textOf(source)};`;
};

/** @hime5 plover.split-source.rewrite */
interface Rewrite {
  readonly file: string;
  readonly code: string;
  readonly program: ESTree.Program;
}

const namesOf = (pages: readonly ValueImport[]): ReadonlySet<string> =>
  new Set(
    pipe(
      pages,
      Arr.map(({ name }) => name),
    ),
  );

const withoutPages = (
  { code, program }: Rewrite,
  pages: ReadonlySet<string>,
): RolldownMagicString => {
  const text = new RolldownMagicString(code);
  for (const statement of pipe(program.body, Arr.filter(isValueImport))) {
    const kept = pipe(
      statement.specifiers,
      Arr.filter(({ local }) => !pages.has(local.name)),
    );
    if (Arr.isReadonlyArrayEmpty(kept) && Arr.isReadonlyArrayNonEmpty(statement.specifiers)) {
      text.remove(statement.start, statement.end);
    } else if (kept.length < statement.specifiers.length) {
      text.update(statement.start, statement.end, keptImport(code, statement, kept));
    }
  }
  return text;
};

/** @hime5 plover.split-pages.rewriter */
type Rewriter = (given: Rewrite, split: Split) => RolldownMagicString;

const fetchingPages: Rewriter = (given, { pages, uses }) => {
  const text = withoutPages(given, namesOf(pages));
  for (const { name, start, end } of uses) {
    text.update(start, end, fetched(name));
  }
  return text;
};

const bundlingPages: Rewriter = ({ code }, { uses }) => {
  const text = new RolldownMagicString(code);
  for (const { name, start, end } of uses) {
    text.update(start, end, bundled(name));
  }
  return text;
};

const written = (file: string, text: RolldownMagicString): Written => {
  text.prepend(MAKER_IMPORT);
  return {
    code: text.toString(),
    map: text.generateMap({ source: file, hires: true }).toString(),
  };
};

const rewrittenBy =
  (rewriter: Rewriter) =>
  (file: string, code: string): Effect.Effect<Option.Option<Written>> =>
    parseSource(file, code).pipe(
      Effect.map(({ program }) =>
        pipe(
          Option.some(splitOf(program)),
          Option.filter(({ pages }) => Arr.isReadonlyArrayNonEmpty(pages)),
          Option.map((split) => written(file, rewriter({ file, code, program }, split))),
        ),
      ),
    );

/** @internal */
export const withFetchedPages = rewrittenBy(fetchingPages);

/** @internal */
export const withBundledPages = rewrittenBy(bundlingPages);

/** @internal */
export const pageImportOf = (
  file: string,
  code: string,
  page: string,
): Effect.Effect<Option.Option<ValueImport>> =>
  parseSource(file, code).pipe(
    Effect.map(({ program }) =>
      pipe(
        splitOf(program).pages,
        Arr.findFirst(({ name }) => name === page),
      ),
    ),
  );

/** @internal */
export const pageModule = (exported: string, source: string): Code =>
  literal(source).pipe(Effect.map((from) => `export { ${exported} as page } from ${from};\n`));

/** @internal */
export const onlyReexports = (file: string, code: string): Effect.Effect<boolean> =>
  parseSource(file, code).pipe(
    Effect.map(({ program }) =>
      pipe(
        program.body,
        Arr.every(
          (statement) =>
            statement.type === "ExportAllDeclaration" ||
            (statement.type === "ExportNamedDeclaration" && statement.source !== null),
        ),
      ),
    ),
  );
