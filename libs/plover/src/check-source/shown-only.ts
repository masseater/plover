import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import type { Plugin } from "vite-plus";
import type { ESTree } from "vite/rolldown/utils";

import { parseSource } from "#/parse-source/index.ts";

/** @hime5 plover.shown-only.reactivity */
const REACTIVITY = "effect/reactivity";

/** @hime5 plover.shown-only.module */
const MODULE = `${REACTIVITY}/AsyncResult`;

/** @hime5 plover.shown-only.async-result */
const ASYNC_RESULT = "AsyncResult";

/** @hime5 plover.shown-only.typescript */
const TYPESCRIPT = ["**/*.ts", "**/*.tsx"];

/** @hime5 plover.shown-only.node-modules */
const NODE_MODULES = "**/node_modules/**";

/** @hime5 plover.shown-only.mentions */
const MENTIONS = ['"effect/reactivity', "'effect/reactivity"];

type Specifier = ESTree.ImportDeclaration["specifiers"][number];

const isValue = (specifier: Specifier): boolean =>
  specifier.type !== "ImportSpecifier" || specifier.importKind === "value";

const namesAsyncResult = (specifier: Specifier): boolean =>
  specifier.type === "ImportSpecifier" &&
  specifier.imported.type === "Identifier" &&
  specifier.imported.name === ASYNC_RESULT;

const importsAsyncResult = (statement: ESTree.Statement | ESTree.Directive): boolean => {
  if (statement.type !== "ImportDeclaration" || statement.importKind === "type") {
    return false;
  }
  const values = pipe(statement.specifiers, Arr.filter(isValue));
  if (statement.source.value === MODULE) {
    return Arr.isReadonlyArrayNonEmpty(values);
  }
  return statement.source.value === REACTIVITY && pipe(values, Arr.some(namesAsyncResult));
};

/** @internal */
export const usesAsyncResult = (file: string, code: string): Effect.Effect<boolean> =>
  parseSource(file, code).pipe(
    Effect.map(({ program }) => pipe(program.body, Arr.some(importsAsyncResult))),
  );

const message = (file: string): string =>
  `${file} imports AsyncResult from effect/reactivity as a value. A plover app shows a query with shown or shownList from @r_masseater/plover, which require the loading, failed and empty states. Use settled for the value alone and together to wait for several queries, and import AsyncResult only as a type.`;

/** @internal */
export const shownOnly = (): Plugin => ({
  name: "plover:shown-only",
  enforce: "pre",
  transform: {
    filter: { id: { include: TYPESCRIPT, exclude: NODE_MODULES }, code: MENTIONS },
    handler(code, id): Promise<void> {
      const inApp = Effect.succeed(Str.startsWith(`${this.environment.config.root}/`)(id));
      const found = usesAsyncResult(id, code).pipe(
        Effect.when(inApp),
        Effect.map(Option.getOrElse(() => false)),
      );
      return Effect.sync(() => this.error(message(id))).pipe(
        Effect.when(found),
        Effect.asVoid,
        Effect.runPromise,
      );
    },
  },
});
