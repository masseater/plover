import { fileURLToPath } from "node:url";

import { matcher } from "@r_masseater/quinvaro/glob";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Order,
  Path,
  Record,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { Environment, Plugin } from "vite-plus";
import type { ESTree } from "vite/rolldown/utils";

import { PACKAGE_URL } from "#/package-url.ts";

import { importersIn, servesOnlyActs } from "./act-helpers.ts";
import { diagnosticsText } from "./build-error.ts";
import type { PloverDiagnostic } from "./build-error.ts";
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
const OUTSIDE_APP = ["**/node_modules/**", "**/*.test.ts", "**/src/generated/**", "**/*.act.ts"];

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

/** @hime5 plover.source-gate.linked-spec */
const LINKED_SPEC = "workspace:";

/** @hime5 plover.source-gate.dependency-specs */
const DependencySpecs = Schema.Record(Schema.String, Schema.String);

/** @hime5 plover.source-gate.plover-manifest */
const PloverManifest = Schema.fromJsonString(
  Schema.Struct({
    dependencies: Schema.optional(DependencySpecs),
    devDependencies: Schema.optional(DependencySpecs),
  }),
);

const linkedNames = ({
  dependencies = {},
  devDependencies = {},
}: typeof PloverManifest.Type): readonly string[] =>
  pipe(
    Record.toEntries({ ...dependencies, ...devDependencies }),
    Arr.filter(([, spec]) => Str.startsWith(LINKED_SPEC)(spec)),
    Arr.map(([name]) => name),
  );

/** @internal */
export const ploverRoots: Effect.Effect<
  readonly string[],
  never,
  FileSystem.FileSystem | Path.Path
> = Effect.gen(function* roots() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const linked = yield* fs.readFileString(path.join(PLOVER_PACKAGE, "package.json")).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(PloverManifest)),
    Effect.map(linkedNames),
    Effect.orElseSucceed((): readonly string[] => []),
  );
  const found = yield* Effect.forEach(
    linked,
    (name) =>
      fs.realPath(path.join(PLOVER_PACKAGE, "node_modules", name)).pipe(
        Effect.map((real) => `${real}/`),
        Effect.option,
      ),
    { concurrency: 1 },
  );
  return [PLOVER_PACKAGE, ...Arr.getSomes(found)];
});

const gated =
  (plover: readonly string[]) =>
  (gate: Gate, root: string, id: string): boolean => {
    if (gate.reach === "app") {
      return Str.startsWith(`${root}/src/`)(id);
    }
    return !pipe(
      plover,
      Arr.some((own) => Str.startsWith(own)(id)),
    );
  };

/** @hime5 plover.source-gate.typescript-file */
const TYPESCRIPT_FILE = matcher(TYPESCRIPT);

/** @internal */
export const checksWithin =
  (plover: readonly string[]) =>
  (gate: Gate, root: string, id: string): boolean =>
    gated(plover)(gate, root, id) && !matcher(excludedBy(gate))(id) && TYPESCRIPT_FILE(id);

/** @internal */
export const checks: (gate: Gate, root: string, id: string) => boolean = checksWithin([
  PLOVER_PACKAGE,
]);

/** @internal */
export const diagnosticsOf =
  (gate: Gate) =>
  (
    file: string,
    code: string,
    findings: readonly Finding[],
  ): readonly (typeof PloverDiagnostic.Type)[] =>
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
    );

/** @internal */
export const findingsIn = (
  gate: Gate,
  file: string,
  code: string,
): Effect.Effect<readonly Finding[]> =>
  parseSource(file, code).pipe(Effect.map(({ program }) => gate.findings(program, code)));

const keptIn =
  (file: string, code: string) =>
  (
    gate: Gate,
  ): Effect.Effect<
    readonly (typeof PloverDiagnostic.Type)[],
    never,
    FileSystem.FileSystem | Path.Path
  > => {
    const allowed = Option.match(Option.fromUndefinedOr(gate.allowed), {
      onNone: () => Effect.succeed<ReadonlySet<string>>(new Set()),
      onSome: (of) => of(file),
    });
    return Effect.all([findingsIn(gate, file, code), allowed], { concurrency: 1 }).pipe(
      Effect.map(([findings, exempt]) => diagnosticsOf(gate)(file, code, kept(findings, exempt))),
    );
  };

/** @hime5 plover.source-gate.dev-mode */
const DEV_MODE = "dev";

const loadRoots = (keep: (roots: readonly string[]) => void): Promise<void> =>
  run(
    ploverRoots.pipe(
      Effect.flatMap((roots) =>
        Effect.sync((): void => {
          keep(roots);
        }),
      ),
    ),
  );

const sortedFound = (
  found: ReadonlyMap<string, readonly (typeof PloverDiagnostic.Type)[]>,
): readonly (typeof PloverDiagnostic.Type)[] =>
  pipe(
    [...found.entries()],
    Arr.sortWith(([id]) => id, Order.String),
    Arr.flatMap(([, list]) => list),
  );

const servesActs = (environment: Environment, id: string): boolean =>
  environment.mode === DEV_MODE && servesOnlyActs(importersIn(environment.moduleGraph), id);

/** @internal */
export const sourceChecks = (name: string, gates: readonly Gate[]): Plugin => {
  const found = new Map<string, readonly (typeof PloverDiagnostic.Type)[]>();
  let plover: readonly string[] = [PLOVER_PACKAGE];
  return {
    name,
    enforce: "pre",
    buildStart(): Promise<void> {
      found.clear();
      return loadRoots((roots) => {
        plover = roots;
      });
    },
    transform: {
      filter: { id: { include: TYPESCRIPT, exclude: [...OUTSIDE_APP] } },
      handler(code, id): Promise<void> {
        const { environment } = this;
        const applying = pipe(
          gates,
          Arr.filter((gate) => checksWithin(plover)(gate, environment.config.root, id)),
          Arr.filter(() => !servesActs(environment, id)),
        );
        const settle = (diagnostics: readonly (typeof PloverDiagnostic.Type)[]): void => {
          found.delete(id);
          if (Arr.isReadonlyArrayNonEmpty(diagnostics) && environment.mode === DEV_MODE) {
            this.error(diagnosticsText(diagnostics));
          }
          if (Arr.isReadonlyArrayNonEmpty(diagnostics)) {
            found.set(id, diagnostics);
          }
        };
        return run(
          Effect.forEach(applying, keptIn(id, code), { concurrency: 1 }).pipe(
            Effect.flatMap((lists) =>
              Effect.sync((): void => {
                settle(Arr.flatten(lists));
              }),
            ),
          ),
        );
      },
    },
    buildEnd(): void {
      const diagnostics = sortedFound(found);
      if (Arr.isReadonlyArrayNonEmpty(diagnostics)) {
        this.error(diagnosticsText(diagnostics));
      }
    },
  };
};

/** @internal */
export const sourceGate = (gate: Gate): Plugin => sourceChecks(gate.name, [gate]);
