import { fileURLToPath } from "node:url";

import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import type { FileSystem, Path } from "effect";
import type { Plugin } from "vite-plus";
import type { ESTree } from "vite/rolldown/utils";

import { PACKAGE_URL } from "#/package-url.ts";

import { diagnosticsText } from "./build-error.ts";
import { run } from "./load-sources.ts";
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
  readonly contract: string;
  readonly reach: "app" | "workspace";
  readonly servers?: true;
  readonly findings: (program: ESTree.Program, code: string) => readonly Finding[];
  readonly allowed?: (
    file: string,
  ) => Effect.Effect<ReadonlySet<string>, never, FileSystem.FileSystem | Path.Path>;
}

const kept = (findings: readonly Finding[], exempt: ReadonlySet<string>): readonly Finding[] =>
  pipe(
    findings,
    Arr.filter(({ invariantId }) => !exempt.has(invariantId)),
  );

/** @hime5 plover.source-gate.typescript */
const TYPESCRIPT = ["**/*.ts", "**/*.tsx"];

/** @hime5 plover.source-gate.outside-app */
const OUTSIDE_APP = ["**/node_modules/**", "**/*.test.ts", "**/src/generated/**"];

/** @hime5 plover.source-gate.server-files */
const SERVER_FILES = "**/*.server.ts";

const excludedBy = (gate: Gate): readonly string[] => {
  if (gate.servers === true) {
    return OUTSIDE_APP;
  }
  return [...OUTSIDE_APP, SERVER_FILES];
};

/** @hime5 plover.source-gate.first-line */
const FIRST_LINE = 1;

const placeOf = (code: string, at: number): Readonly<{ line: number; column: number }> => {
  const lines = Str.split("\n")(Str.takeLeft(at)(code));
  const column = Option.match(Arr.last(lines), {
    onNone: () => FIRST_LINE,
    onSome: (line) => line.length + FIRST_LINE,
  });
  return { line: lines.length, column };
};

/** @hime5 plover.source-gate.plover-package */
const PLOVER_PACKAGE = fileURLToPath(PACKAGE_URL);

const gated = (gate: Gate, root: string, id: string): boolean => {
  if (gate.reach === "app") {
    return Str.startsWith(`${root}/src/`)(id);
  }
  return !Str.startsWith(PLOVER_PACKAGE)(id);
};

/** @internal */
export const reportOf =
  (gate: Gate) =>
  (file: string, code: string, findings: readonly Finding[]): string =>
    diagnosticsText(
      pipe(
        findings,
        Arr.map(({ invariantId, at, problem, fix }) => ({
          invariantId,
          file,
          ...placeOf(code, at),
          problem,
          expectedContract: gate.contract,
          fixExample: fix,
        })),
      ),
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
    filter: { id: { include: TYPESCRIPT, exclude: [...excludedBy(gate)] } },
    handler(code, id): Promise<void> {
      if (!gated(gate, this.environment.config.root, id)) {
        return Promise.resolve();
      }
      const report = (findings: readonly Finding[]) => (): never =>
        this.error(reportOf(gate)(id, code, findings));
      const fail = (findings: readonly Finding[]): Effect.Effect<void> => {
        const found = Effect.succeed(Arr.isReadonlyArrayNonEmpty(findings));
        return Effect.sync(report(findings)).pipe(Effect.when(found), Effect.asVoid);
      };
      const allowed = Option.match(Option.fromUndefinedOr(gate.allowed), {
        onNone: () => Effect.succeed<ReadonlySet<string>>(new Set()),
        onSome: (of) => of(id),
      });
      return run(
        Effect.all([findingsIn(gate, id, code), allowed], { concurrency: 1 }).pipe(
          Effect.map(([findings, exempt]) => kept(findings, exempt)),
          Effect.flatMap(fail),
        ),
      );
    },
  },
});
