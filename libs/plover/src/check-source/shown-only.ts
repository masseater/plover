import { Array as Arr, pipe } from "effect";
import type { ESTree } from "vite/rolldown/utils";

import type { Finding, Gate } from "./source-gate.ts";

/** @hime5 plover.shown-only.reactivity */
const REACTIVITY = "effect/reactivity";

/** @hime5 plover.shown-only.module */
const MODULE = `${REACTIVITY}/AsyncResult`;

/** @hime5 plover.shown-only.async-result */
const ASYNC_RESULT = "AsyncResult";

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
export const shownFindings = (program: ESTree.Program): readonly Finding[] =>
  pipe(
    program.body,
    Arr.filter(importsAsyncResult),
    Arr.map(({ start }) => ({
      invariantId: "plover/shown-only",
      at: start,
      problem:
        "AsyncResult imported as a value lets a view leave out the loading, failed or empty state of a query.",
      fix: "Show a query with shown or shownList from @r_masseater/plover. Use settled for the value alone and together to wait for several queries, and import AsyncResult only as a type.",
    })),
  );

/**
 * @hime5 plover.shown-only.shown-gate
 * @internal
 */
export const shownGate: Gate = {
  name: "plover:shown-only",
  contract: "A view shows every query with its loading, failed and empty states.",
  reach: "app",
  servers: true,
  findings: shownFindings,
};
