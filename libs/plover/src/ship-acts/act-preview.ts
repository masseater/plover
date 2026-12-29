import { Array as Arr, Effect, pipe } from "effect";
import type { Plugin } from "vite-plus";
import { RolldownMagicString } from "vite/rolldown";
import type { ESTree } from "vite/rolldown/utils";

import { ACT_SUFFIX } from "#/app-files/index.ts";
import { isSheet } from "#/check-source/index.ts";
import { parseSource } from "#/parse-source/index.ts";
import { run } from "#/run-build/index.ts";

const sheetImports = (program: ESTree.Program): readonly ESTree.ImportDeclaration[] =>
  pipe(
    program.body,
    Arr.filter((node): node is ESTree.ImportDeclaration => node.type === "ImportDeclaration"),
    Arr.filter(
      ({ source, specifiers }) =>
        isSheet(source.value) && Arr.isReadonlyArrayEmpty(Arr.fromIterable(specifiers)),
    ),
  );

/** @hime5 plover.act-preview.inline */
const INLINE = "?inline";

/** @hime5 plover.act-preview.quote */
const QUOTE = 1;

const wearing = (sheet: string): string => `
if (typeof document !== "undefined") {
  const worn = new CSSStyleSheet();
  worn.replaceSync(${sheet});
  document.adoptedStyleSheets.push(worn);
}
`;

/** @internal */
export const withWornSheets = (file: string, code: string): Effect.Effect<RolldownMagicString> =>
  parseSource(file, code).pipe(
    Effect.map(({ program }) => {
      const text = new RolldownMagicString(code);
      for (const [order, { end, source }] of sheetImports(program).entries()) {
        const sheet = `actSheet${String(order)}`;
        text.appendLeft(source.start, `${sheet} from `);
        text.appendLeft(source.end - QUOTE, INLINE);
        text.appendLeft(end, wearing(sheet));
      }
      return text;
    }),
  );

/** @internal */
export const actPreview = (): Plugin => ({
  name: "plover:act-preview",
  apply: "serve",
  enforce: "pre",
  transform: {
    filter: { id: { include: `**/*${ACT_SUFFIX}`, exclude: "**/node_modules/**" } },
    handler(code, id): Promise<Readonly<{ code: string; map: string }>> {
      return run(
        withWornSheets(id, code).pipe(
          Effect.map((text) => ({
            code: text.toString(),
            map: text.generateMap({ hires: true, source: id }).toString(),
          })),
        ),
      );
    },
  },
});
