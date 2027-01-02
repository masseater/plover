import { run } from "@r_masseater/node-repo/process";
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Order,
  Path,
  Predicate,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError, Scope } from "effect";
import type { ChildProcessSpawner } from "effect/process";
import { array, constantFrom, record } from "fast-check";
import { build } from "vite-plus";

import { nodeServices } from "#/node-files/index.ts";

import { lintRulesIn } from "./lint-rules.ts";
import { sourceGates } from "./source-gates.ts";

/** @hime5 plover.source-checks-oracle.severities */
const SEVERITIES = pipe(
  lintRulesIn([]),
  Rec.mapEntries((_rule, name) => [`plover/${name}`, "error"] as const),
);

/** @hime5 plover.source-checks-oracle.fragment */
type Fragment = "console" | "now" | "random" | "clean";

/** @hime5 plover.source-checks-oracle.silence */
type Silence = "none" | "line" | "file";

/** @hime5 plover.source-checks-oracle.source-file */
interface SourceFile {
  readonly fragments: readonly Fragment[];
  readonly silence: Silence;
}

/** @hime5 plover.source-checks-oracle.plan */
interface Plan {
  readonly files: readonly SourceFile[];
}

/** @hime5 plover.source-checks-oracle.trace */
type Trace = readonly Observation[];

/** @hime5 plover.source-checks-oracle.line */
interface Line {
  readonly text: string;
  readonly fragment: Option.Option<Fragment>;
}

/** @hime5 plover.source-checks-oracle.placed */
const Placed = Schema.Struct({
  file: Schema.String,
  invariantId: Schema.String,
  line: Schema.Finite,
  column: Schema.Finite,
});

/** @hime5 plover.source-checks-oracle.code */
const CODE: Readonly<Record<Fragment, string>> = {
  console: "console.log(1);",
  now: "Date.now();",
  random: "Math.random();",
  clean: "void 0;",
};

/** @hime5 plover.source-checks-oracle.invariant */
const INVARIANT: Readonly<Record<Fragment, Option.Option<string>>> = {
  console: Option.some("plover/raw-console"),
  now: Option.some("plover/determinism"),
  random: Option.some("plover/determinism"),
  clean: Option.none(),
};

/** @hime5 plover.source-checks-oracle.fragments */
const FRAGMENTS: readonly Fragment[] = ["console", "now", "random", "clean"];

/** @hime5 plover.source-checks-oracle.silences */
const SILENCES: readonly Silence[] = ["none", "line", "file"];

/** @hime5 plover.source-checks-oracle.silence-line */
const SILENCE_LINE: Line = { text: "// oxlint-disable-next-line", fragment: Option.none() };

/** @hime5 plover.source-checks-oracle.file-header */
const FILE_HEADER: Readonly<Record<Silence, readonly Line[]>> = {
  none: [],
  line: [],
  file: [{ text: "/* oxlint-disable */", fragment: Option.none() }],
};

/** @hime5 plover.source-checks-oracle.silences-lines */
const SILENCES_LINES: Readonly<Record<Silence, boolean>> = {
  none: false,
  line: true,
  file: false,
};

/** @hime5 plover.source-checks-oracle.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 plover.source-checks-oracle.place-step */
const PLACE_STEP = 1;

/** @hime5 plover.source-checks-oracle.only-entry */
const ONLY_ENTRY = 1;

/** @hime5 plover.source-checks-oracle.runs */
const RUNS = 10;

/** @hime5 plover.source-checks-oracle.bases */
const BASES = 2;

/** @hime5 plover.source-checks-oracle.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 plover.source-checks-oracle.max-files */
const MAX_FILES = 3;

/** @hime5 plover.source-checks-oracle.max-lines */
const MAX_LINES = 4;

/** @hime5 plover.source-checks-oracle.timeout */
const TIMEOUT = 600_000;

/** @hime5 plover.source-checks-oracle.authority */
const AUTHORITY =
  "Decision by masseater (GitHub masseater), 2026-12-21: the approved plover API definition, page 検査の契約: oxlint and the build run one implementation of each check and report the same findings, silencing lint never changes the build, and the build collects every finding before it stops (masseater/masseater.dev#2589).";

/** @hime5 plover.source-checks-oracle.manifest */
const MANIFEST = '{ "dependencies": { "@r_masseater/plover": "*" } }';

/** @hime5 plover.source-checks-oracle.lint-plugin */
const LINT_PLUGIN = new URL("../oxlint-plugin.ts", import.meta.url);

/** @hime5 plover.source-checks-oracle.vite-plus-manifest */
const VITE_PLUS_MANIFEST = new URL(import.meta.resolve("vite-plus/package.json"));

/** @hime5 plover.source-checks-oracle.lint-checkpoint */
const LINT = "lint";

/** @hime5 plover.source-checks-oracle.build-checkpoint */
const BUILD = "build";

/** @hime5 plover.source-checks-oracle.oxlint-span */
const OxlintSpan = Schema.Struct({ line: Schema.Finite, column: Schema.Finite });

/** @hime5 plover.source-checks-oracle.oxlint-label */
const OxlintLabel = Schema.Struct({ span: OxlintSpan });

/** @hime5 plover.source-checks-oracle.oxlint-diagnostic */
const OxlintDiagnostic = Schema.Struct({
  code: Schema.String,
  filename: Schema.String,
  labels: Schema.Array(OxlintLabel),
});

/** @hime5 plover.source-checks-oracle.oxlint-report */
const OxlintReport = Schema.Struct({ diagnostics: Schema.Array(OxlintDiagnostic) });

/** @hime5 plover.source-checks-oracle.lint-config-schema */
const LintConfigJson = Schema.fromJsonString(
  Schema.Struct({
    jsPlugins: Schema.Array(Schema.String),
    rules: Schema.Record(Schema.String, Schema.String),
  }),
);

/** @hime5 plover.source-checks-oracle.plover-code-prefix */
const PLOVER_CODE_PREFIX = "plover(";

const decodeReport = Schema.decodeUnknownEffect(Schema.fromJsonString(OxlintReport));

const decodeDiagnostic = Schema.decodeUnknownOption(Schema.fromJsonString(Placed));

const encodeLintConfig = Schema.encodeEffect(LintConfigJson);

const byPlace = Order.Struct({
  file: Order.String,
  line: Order.Number,
  column: Order.Number,
  invariantId: Order.String,
});

const sortedPlaces = (places: readonly (typeof Placed.Type)[]): readonly (typeof Placed.Type)[] =>
  Arr.sortWith(places, (place) => place, byPlace);

const fileName = (index: number): string => `src/f${String(index)}.ts`;

const isDirty = (fragment: Fragment): boolean => Option.isSome(INVARIANT[fragment]);

const fragmentLines =
  (silence: Silence) =>
  (fragment: Fragment): readonly Line[] => {
    const code: Line = { text: CODE[fragment], fragment: Option.some(fragment) };
    if (SILENCES_LINES[silence] && isDirty(fragment)) {
      return [SILENCE_LINE, code];
    }
    return [code];
  };

const linesOf = (source: SourceFile): readonly Line[] => {
  const linesOfFragment = fragmentLines(source.silence);
  return Arr.appendAll(
    FILE_HEADER[source.silence],
    pipe(source.fragments, Arr.flatMap(linesOfFragment)),
  );
};

const textOf = (source: SourceFile): string =>
  `${pipe(
    linesOf(source),
    Arr.map(({ text }) => text),
    Arr.join("\n"),
  )}\n`;

const owedIn = (source: SourceFile, index: number): readonly (typeof Placed.Type)[] =>
  pipe(
    linesOf(source),
    Arr.flatMap((line, at) =>
      pipe(
        line.fragment,
        Option.flatMap((fragment) => INVARIANT[fragment]),
        Option.map((invariantId) => ({
          file: fileName(index),
          invariantId,
          line: at + PLACE_STEP,
          column: SINGLE_UNIT,
        })),
        Option.toArray,
      ),
    ),
  );

const owedBy = (
  plan: Plan,
  reads: (source: SourceFile) => boolean,
): readonly (typeof Placed.Type)[] =>
  pipe(
    plan.files,
    Arr.flatMap((source, index) => {
      if (reads(source)) {
        return owedIn(source, index);
      }
      return [];
    }),
    sortedPlaces,
  );

const lintModel = (plan: Plan): readonly (typeof Placed.Type)[] =>
  owedBy(plan, ({ silence }) => silence === "none");

const buildModel = (plan: Plan): readonly (typeof Placed.Type)[] => owedBy(plan, () => true);

const appWritten = Effect.fn(function* appWritten(
  plan: Plan,
): Effect.fn.Return<
  string,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped();
  yield* fs.makeDirectory(path.join(root, "src"));
  yield* fs.writeFileString(path.join(root, "package.json"), MANIFEST);
  yield* fs.writeFileString(path.join(root, "src", "app.ts"), "");
  yield* Effect.forEach(
    plan.files,
    (source, index) => fs.writeFileString(path.join(root, fileName(index)), textOf(source)),
    { concurrency: 1, discard: true },
  );
  return root;
});

const placedOfLint = (diagnostic: typeof OxlintDiagnostic.Type): readonly (typeof Placed.Type)[] =>
  pipe(
    Arr.head(diagnostic.labels),
    Option.filter(() => Str.startsWith(PLOVER_CODE_PREFIX)(diagnostic.code)),
    Option.map(({ span }) => ({
      file: diagnostic.filename,
      invariantId: `plover/${Str.slice(PLOVER_CODE_PREFIX.length, -PLACE_STEP)(diagnostic.code)}`,
      line: span.line,
      column: span.column,
    })),
    Option.toArray,
  );

const linted = Effect.fn(function* linted(
  root: string,
): Effect.fn.Return<
  readonly (typeof Placed.Type)[],
  PlatformError.PlatformError | PlatformError.BadArgument | Schema.SchemaError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const plugin = yield* path.fromFileUrl(LINT_PLUGIN);
  const config = yield* encodeLintConfig({ jsPlugins: [plugin], rules: SEVERITIES });
  yield* fs.writeFileString(path.join(root, ".oxlintrc.json"), config);
  const manifest = yield* path.fromFileUrl(VITE_PLUS_MANIFEST);
  const oxlint = path.join(path.dirname(manifest), "..", "oxlint", "bin", "oxlint");
  const output = yield* run(oxlint, ["-c", ".oxlintrc.json", "--format", "json", "src"], {
    cwd: root,
  }).pipe(Effect.catchTag("CommandFailed", (failure) => Effect.succeed(failure.output)));
  const report = yield* decodeReport(output);
  return pipe(report.diagnostics, Arr.flatMap(placedOfLint), sortedPlaces);
});

const messageOf = (cause: unknown): string =>
  Option.match(Option.liftPredicate(cause, Predicate.isError), {
    onNone: () => String(cause),
    onSome: ({ message }) => message,
  });

const jsonIn = (line: string): Option.Option<string> =>
  Option.map(Str.indexOf("{")(line), (start) => Str.slice(start)(line));

const diagnosticIn = (line: string): readonly (typeof Placed.Type)[] =>
  jsonIn(line).pipe(Option.flatMap(decodeDiagnostic), Option.toArray);

const placedIn =
  (root: string) =>
  (message: string): readonly (typeof Placed.Type)[] =>
    pipe(
      Str.split("\n")(message),
      Arr.flatMap(diagnosticIn),
      Arr.map(({ invariantId, file, line, column }) => ({
        file: Str.slice(root.length + PLACE_STEP)(file),
        invariantId,
        line,
        column,
      })),
      sortedPlaces,
    );

const built = Effect.fn(function* built(
  plan: Plan,
  root: string,
): Effect.fn.Return<readonly (typeof Placed.Type)[], never, Path.Path> {
  const path = yield* Path.Path;
  const input = Arr.makeBy(plan.files.length, (index) => path.join(root, fileName(index)));
  return yield* Effect.tryPromise({
    try: () =>
      build({
        root,
        configFile: false,
        logLevel: "silent",
        plugins: [...sourceGates()],
        build: { write: false, rolldownOptions: { input } },
      }),
    catch: (error) => placedIn(root)(messageOf(error)),
  }).pipe(
    Effect.match({
      onSuccess: (): readonly (typeof Placed.Type)[] => [],
      onFailure: (placed) => placed,
    }),
  );
});

const valueAt = (observations: Trace, checkpoint: string): unknown =>
  pipe(
    observations,
    Arr.findFirst((observation) => observation.checkpoint === checkpoint),
    Option.map(({ value }) => value),
    Option.getOrNull,
  );

const sameAs =
  (checkpoint: string, law: string) =>
  (observations: Trace, expected: unknown): Verdict =>
    differs(checkpoint, law, valueAt(observations, checkpoint), expected) ?? pass;

const silencedDirt = ({ silence, fragments }: SourceFile): boolean =>
  silence !== "none" && pipe(fragments, Arr.some(isDirty));

const reachOf = (plan: Plan): readonly string[] =>
  Arr.appendAll(
    pipe(
      ["dirty files"],
      Arr.filter(
        () =>
          pipe(
            plan.files,
            Arr.filter(({ fragments }) => pipe(fragments, Arr.some(isDirty))),
          ).length > ONLY_ENTRY,
      ),
    ),
    pipe(
      ["silenced finding"],
      Arr.filter(() => pipe(plan.files, Arr.some(silencedDirt))),
    ),
  );

const observed = (
  observe: (checkpoint: string, value: unknown) => void,
  checkpoint: string,
  placing: Effect.Effect<
    readonly (typeof Placed.Type)[],
    PlatformError.PlatformError | PlatformError.BadArgument | Schema.SchemaError,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
  >,
): Promise<void> =>
  placing.pipe(
    Effect.match({
      onSuccess: (placed): readonly unknown[] => placed,
      onFailure: ({ message }) => [`${checkpoint} failed: ${message}`],
    }),
    Effect.flatMap((value) =>
      Effect.sync((): void => {
        observe(checkpoint, value);
      }),
    ),
    Effect.scoped,
    Effect.provide(nodeServices),
    Effect.runPromise,
  );

const replaced =
  (checkpoint: string, wrong: (value: unknown) => unknown) =>
  (trace: Trace): Trace =>
    pipe(
      trace,
      Arr.map((observation) => {
        if (observation.checkpoint === checkpoint) {
          return { ...observation, value: wrong(observation.value) };
        }
        return observation;
      }),
    );

const firstOnly = (value: unknown): unknown => {
  if (Arr.isArray(value)) {
    return Arr.take(value, ONLY_ENTRY);
  }
  return value;
};

/** @hime5 plover.source-checks-oracle.source-file-arb */
const sourceFileArb = record({
  fragments: array(constantFrom(...FRAGMENTS), { minLength: SINGLE_UNIT, maxLength: MAX_LINES }),
  silence: constantFrom(...SILENCES),
});

/** @hime5 plover.source-checks-oracle.unsilenced-arb */
const unsilencedArb = record({
  fragments: array(constantFrom(...FRAGMENTS), { minLength: SINGLE_UNIT, maxLength: MAX_LINES }),
  silence: constantFrom<Silence>("none"),
});

/** @hime5 plover.source-checks-oracle.plan-arb */
const planArb = record({
  files: array(sourceFileArb, { minLength: SINGLE_UNIT, maxLength: MAX_FILES }),
});

/** @hime5 plover.source-checks-oracle.unsilenced-plan-arb */
const unsilencedPlanArb = record({
  files: array(unsilencedArb, { minLength: SINGLE_UNIT, maxLength: MAX_FILES }),
});

/** @hime5 plover.source-checks-oracle.two-dirty */
const TWO_DIRTY: Plan = {
  files: [
    { fragments: ["console", "clean"], silence: "none" },
    { fragments: ["clean", "now"], silence: "none" },
  ],
};

/** @hime5 plover.source-checks-oracle.silenced */
const SILENCED: Plan = {
  files: [
    { fragments: ["random", "console"], silence: "line" },
    { fragments: ["now"], silence: "file" },
  ],
};

oracleProperty({
  id: "plover.source-checks.lint-reports-the-checks",
  owns: [
    "src/check-source/lint-rules.ts",
    "src/check-source/raw-console.ts",
    "src/check-source/determinism.ts",
  ],
  law: {
    statement:
      "For every set of app source files that nothing silences, oxlint with the lint configuration that plover exports reports exactly the findings the plover checks owe: one per console use and per Date.now() or Math.random() call, at the line and column where that expression starts, under its invariant id.",
    authority: AUTHORITY,
    limits:
      "Files are plain .ts files under src/ with one statement per line at column 1, drawn from console.log, Date.now, Math.random and a clean void 0. Server files, *.test.ts files and the other checks of plover are not generated.",
  },
  histories: {
    arbitrary: unsilencedPlanArb,
    runs: RUNS,
    bases: BASES,
    fixedSeeds: FIXED_SEEDS,
    states: ["dirty files"],
    measured: ["silenced finding"],
    constructed: [
      { name: "two dirty files", enters: ["dirty files"], build: (): Plan => TWO_DIRTY },
    ],
  },
  reached: (plan) => reachOf(plan),
  model: (plan) => lintModel(plan),
  driver: (plan, observe) => observed(observe, LINT, Effect.flatMap(appWritten(plan), linted)),
  check: (_plan, observations, expected) =>
    sameAs(LINT, "lint reports the checks")(observations, expected),
  calibrations: [
    {
      name: "lint that drops the second file",
      law: "lint reports the checks",
      history: { constructed: "two dirty files" },
      corrupt: replaced(LINT, firstOnly),
    },
  ],
  timeout: TIMEOUT,
});

oracleProperty({
  id: "plover.source-checks.build-reports-every-finding",
  owns: [
    "src/check-source/gate-scope.ts",
    "src/check-source/source-gate.ts",
    "src/check-source/source-gates.ts",
  ],
  law: {
    statement:
      "For every set of app source files, the build stops with every finding the plover checks owe across all files at once, at the same lines and columns that lint reports, and a lint silencing comment (a line or a whole-file oxlint-disable) leaves those findings unchanged.",
    authority: AUTHORITY,
    limits:
      "Silencing by a nested lint configuration or an ignore file is not generated: the build reads neither, so it cannot change the build's findings. The build is a Vite production build of the generated files with the plugins that plover installs for source checks and no others.",
  },
  histories: {
    arbitrary: planArb,
    runs: RUNS,
    bases: BASES,
    fixedSeeds: FIXED_SEEDS,
    states: ["dirty files", "silenced finding"],
    constructed: [
      { name: "two dirty files", enters: ["dirty files"], build: (): Plan => TWO_DIRTY },
      {
        name: "silenced findings",
        enters: ["dirty files", "silenced finding"],
        build: (): Plan => SILENCED,
      },
    ],
  },
  reached: (plan) => reachOf(plan),
  model: (plan) => buildModel(plan),
  driver: (plan, observe) =>
    observed(
      observe,
      BUILD,
      Effect.flatMap(appWritten(plan), (root) => built(plan, root)),
    ),
  check: (_plan, observations, expected) =>
    sameAs(BUILD, "build reports every finding")(observations, expected),
  calibrations: [
    {
      name: "a build that honours lint silencing",
      law: "build reports every finding",
      history: { constructed: "silenced findings" },
      corrupt: replaced(BUILD, () => []),
    },
  ],
  timeout: TIMEOUT,
});
