import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import type { Plugin } from "vite-plus";
import type { ESTree } from "vite/rolldown/utils";

import { parseSource } from "./parse-source.ts";

/**
 * @hime5 plover.source-gate.finding
 * @internal
 */
export interface Finding {
  readonly invariantId: string;
  readonly at: number;
  readonly problem: string;
  readonly fix: string;
}

/**
 * @hime5 plover.source-gate.gate
 * @internal
 */
export interface Gate {
  readonly name: string;
  readonly findings: (program: ESTree.Program, code: string) => readonly Finding[];
}

/** @hime5 plover.source-gate.typescript */
const TYPESCRIPT = ["**/*.ts", "**/*.tsx"];

/** @hime5 plover.source-gate.outside-app */
const OUTSIDE_APP = ["**/node_modules/**", "**/*.server.ts", "**/*.test.ts", "**/src/generated/**"];

/** @hime5 plover.source-gate.first-line */
const FIRST_LINE = 1;

const placeOf = (code: string, at: number): string => {
  const lines = Str.split("\n")(Str.takeLeft(at)(code));
  const column = Option.match(Arr.last(lines), {
    onNone: () => FIRST_LINE,
    onSome: (line) => line.length + FIRST_LINE,
  });
  return `${lines.length.toString()}:${column.toString()}`;
};

/** @internal */
export const reportOf = (file: string, code: string, findings: readonly Finding[]): string =>
  pipe(
    findings,
    Arr.map(
      ({ invariantId, at, problem, fix }) =>
        `${file}:${placeOf(code, at)} [${invariantId}] ${problem} ${fix}`,
    ),
    Arr.join("\n"),
  );

/** @internal */
export const findingsIn = (
  gate: Gate,
  file: string,
  code: string,
): Effect.Effect<readonly Finding[]> =>
  parseSource(file, code).pipe(Effect.map(({ program }) => gate.findings(program, code)));

/** @internal */
export const sourceGate = (gate: Gate): Plugin => ({
  name: gate.name,
  enforce: "pre",
  transform: {
    filter: { id: { include: TYPESCRIPT, exclude: OUTSIDE_APP } },
    handler(code, id): Promise<void> {
      if (!Str.startsWith(`${this.environment.config.root}/src/`)(id)) {
        return Promise.resolve();
      }
      const report = (findings: readonly Finding[]) => (): never =>
        this.error(reportOf(id, code, findings));
      const fail = (findings: readonly Finding[]): Effect.Effect<void> => {
        const found = Effect.succeed(Arr.isReadonlyArrayNonEmpty(findings));
        return Effect.sync(report(findings)).pipe(Effect.when(found), Effect.asVoid);
      };
      return findingsIn(gate, id, code).pipe(Effect.flatMap(fail), Effect.runPromise);
    },
  },
});
