import { commandService } from "@r_masseater/plover-model/command.ts";
import {
  infiniteQueryService,
  queryService,
  streamQueryService,
} from "@r_masseater/plover-model/query.ts";
import { Array as Arr, Effect, Option, Record, pipe } from "effect";
import { RolldownMagicString } from "vite/rolldown";
import { Visitor } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import { parseSource } from "#/parse-source/index.ts";

/** @hime5 plover.derive-keys.plover */
const PLOVER = "@r_masseater/plover";

/** @hime5 plover.derive-keys.makers */
const MAKERS: ReadonlySet<string> = new Set(
  Record.keys({ commandService, infiniteQueryService, queryService, streamQueryService }),
);

/** @hime5 plover.derive-keys.insertion */
interface Insertion {
  readonly at: number;
  readonly text: string;
}

/**
 * @hime5 plover.derive-keys.derived-keys
 * @internal
 */
export interface DerivedKeys {
  readonly code: string;
  readonly map: string;
}

const ploverMakers = (program: ESTree.Program): ReadonlySet<string> =>
  new Set(
    pipe(
      program.body,
      Arr.flatMap((statement) => {
        if (statement.type !== "ImportDeclaration" || statement.source.value !== PLOVER) {
          return [];
        }
        return pipe(
          statement.specifiers,
          Arr.flatMap((specifier) => {
            if (
              specifier.type === "ImportSpecifier" &&
              specifier.imported.type === "Identifier" &&
              MAKERS.has(specifier.imported.name)
            ) {
              return [specifier.local.name];
            }
            return [];
          }),
        );
      }),
    ),
  );

const isMaker =
  (makers: ReadonlySet<string>) =>
  (callee: ESTree.Expression | ESTree.Super): boolean => {
    if (callee.type !== "CallExpression" || Arr.isReadonlyArrayNonEmpty(callee.arguments)) {
      return false;
    }
    return callee.callee.type === "Identifier" && makers.has(callee.callee.name);
  };

/** @hime5 plover.derive-keys.slot */
interface Slot {
  readonly at: number;
  readonly after: string;
}

/** @hime5 plover.derive-keys.closing-paren */
const CLOSING_PAREN = 1;

const slotOf = (call: ESTree.CallExpression): Option.Option<Slot> =>
  Arr.match(call.arguments, {
    onEmpty: () => Option.some({ at: call.end - CLOSING_PAREN, after: "" }),
    onNonEmpty: ([given, ...rest]) => {
      if (
        Arr.isReadonlyArrayNonEmpty(rest) ||
        given.type === "SpreadElement" ||
        given.type === "Literal"
      ) {
        return Option.none();
      }
      return Option.some({ at: given.start, after: ", " });
    },
  });

const keylessSlot =
  (makers: ReadonlySet<string>) =>
  (superClass: ESTree.Expression | null): Option.Option<Slot> =>
    pipe(
      Option.fromNullOr(superClass),
      Option.filter((node): node is ESTree.CallExpression => node.type === "CallExpression"),
      Option.filter(({ callee }) => isMaker(makers)(callee)),
      Option.flatMap(slotOf),
    );

const insertionsOf = (program: ESTree.Program): readonly Insertion[] => {
  const slot = keylessSlot(ploverMakers(program));
  const found: Insertion[] = [];
  const visit = (node: ESTree.Class): void => {
    for (const { at, after } of Option.toArray(slot(node.superClass))) {
      for (const id of Option.toArray(Option.fromNullishOr(node.id))) {
        found.push({ at, text: `"${id.name}"${after}` });
      }
    }
  };
  new Visitor({ ClassDeclaration: visit, ClassExpression: visit }).visit(program);
  return found;
};

const rewritten = (file: string, code: string, insertions: readonly Insertion[]): DerivedKeys => {
  const source = new RolldownMagicString(code);
  for (const { at, text } of insertions) {
    source.appendLeft(at, text);
  }
  return {
    code: source.toString(),
    map: source.generateMap({ source: file, hires: true }).toString(),
  };
};

/** @internal */
export const deriveKeys = ({
  file,
  code,
}: Readonly<{ file: string; code: string }>): Effect.Effect<Option.Option<DerivedKeys>> =>
  parseSource(file, code).pipe(
    Effect.map(({ program }) =>
      pipe(
        Option.some(insertionsOf(program)),
        Option.filter(Arr.isReadonlyArrayNonEmpty),
        Option.map((insertions) => rewritten(file, code, insertions)),
      ),
    ),
  );
