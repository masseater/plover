import { Array as Arr, Option, pipe } from "effect";
import { Visitor } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import type { ValueImport } from "./value-imports.ts";

/**
 * @hime5 plover.named-calls.named-call
 * @internal
 */
export interface NamedCall {
  readonly name: string;
  readonly start: number;
  readonly end: number;
}

/** @internal */
export const importedAs = (
  imports: readonly ValueImport[],
  from: string,
  member: string,
): ReadonlySet<string> =>
  new Set(
    pipe(
      imports,
      Arr.filter(({ source, exported }) => source === from && exported === member),
      Arr.map(({ name }) => name),
    ),
  );

/** @internal */
export const namedCalls = (
  program: ESTree.Program,
  callees: ReadonlySet<string>,
): readonly NamedCall[] => {
  const found: NamedCall[] = [];
  new Visitor({
    CallExpression: ({ callee, arguments: given }): void => {
      for (const first of Option.toArray(Arr.head(given))) {
        if (
          callee.type === "Identifier" &&
          callees.has(callee.name) &&
          first.type === "Identifier"
        ) {
          found.push({ name: first.name, start: first.start, end: first.end });
        }
      }
    },
  }).visit(program);
  return found;
};
