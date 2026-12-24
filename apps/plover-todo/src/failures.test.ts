import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { plover } from "@r_masseater/plover/vite";
import { clearTelemetry, receivedLogs } from "@r_masseater/workers-otel/vitest-otlp";
import { tailRuntimeEnv, tailWorker } from "@r_masseater/workers-otel/vitest-otlp/workers";
import { localIssues, readEventOf } from "cloudflare-logs/issues";
import {
  Array as Arr,
  Duration,
  Effect,
  Equal,
  FileSystem,
  Option,
  Order,
  Path,
  Record as Rec,
  Schedule,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError, Scope } from "effect";
import { Miniflare } from "miniflare";
import { createBuilder } from "vite-plus";
import { expect, test } from "vite-plus/test";

type ReceivedLogRecord = Effect.Success<typeof receivedLogs>[number];

type LocalWorker = Parameters<typeof localIssues>[0];

type RawEvent = Parameters<typeof readEventOf>[0];

const { appRoot, appWorker, walk } = ploverTodo;
const {
  LEAVE,
  PROBE,
  answered,
  click,
  inChrome,
  inFirefox,
  inWebkit,
  leave,
  logged,
  once,
  open,
  respondedWith,
  summarized,
  thrown,
  walked,
} = walk;

type Step = typeof LEAVE;

/** @hime5 plover-todo.failures.test.service */
const SERVICE = "plover-todo";

/** @hime5 plover-todo.failures.test.version */
const VERSION = "local";

/** @hime5 plover-todo.failures.test.probe-value */
const PROBE_VALUE = "plover-todo-probe-secret-for-tests-only";

/** @hime5 plover-todo.failures.test.probe-header */
const PROBE_HEADER = "x-plover-probe";

/** @hime5 plover-todo.failures.test.export-seconds */
const EXPORT_SECONDS = 30;

/** @hime5 plover-todo.failures.test.export */
const EXPORT = Duration.seconds(EXPORT_SECONDS);

/** @hime5 plover-todo.failures.test.poll-milliseconds */
const POLL_MILLISECONDS = 250;

/** @hime5 plover-todo.failures.test.polled */
const POLLED = Schedule.spaced(Duration.millis(POLL_MILLISECONDS));

/** @hime5 plover-todo.failures.test.repository */
const REPOSITORY = new URL("../../../", import.meta.url).pathname;

const sourceOf = (file: string): string =>
  Str.replace(REPOSITORY, "")(new URL(file, import.meta.url).pathname);

/** @hime5 plover-todo.failures.test.thrown-file */
const THROWN_FILE = sourceOf("./failures/thrown.ts");

/** @hime5 plover-todo.failures.test.thrown-path */
const THROWN_PATH = new URL("./failures/thrown.ts", import.meta.url).pathname;

/** @hime5 plover-todo.failures.test.server-file */
const SERVER_FILE = sourceOf("./failures.server.ts");

/** @hime5 plover-todo.failures.test.server-path */
const SERVER_PATH = new URL("./failures.server.ts", import.meta.url).pathname;

/** @hime5 plover-todo.failures.test.first-line */
const FIRST_LINE = 1;

/** @hime5 plover-todo.failures.test.type-error-statement */
const TYPE_ERROR_STATEMENT = "return this.meta.tag;";

/** @hime5 plover-todo.failures.test.gone-statement */
const GONE_STATEMENT = "throw new Error(`todo ";

/** @hime5 plover-todo.failures.test.died-statement */
const DIED_STATEMENT = 'new Error("the browser command died")';

/** @hime5 plover-todo.failures.test.levels */
const LEVELS: Readonly<Record<string, string>> = { error: "ERROR", warn: "WARN" };

/** @hime5 plover-todo.failures.test.warn */
const WARN = 13;

/** @hime5 plover-todo.failures.test.variant */
interface Variant {
  readonly base: `/${string}`;
  readonly browserSampleRate: number;
}

/** @hime5 plover-todo.failures.test.line */
const Line = Schema.Struct({
  message: Schema.String,
  annotations: Schema.Record(Schema.String, Schema.Unknown),
});

const decodeLine = Schema.decodeUnknownOption(Schema.fromJsonString(Line));

const jsonOf = Schema.encodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

const textOf = (value: unknown): string => Option.getOrElse(jsonOf(value), () => "");

const builtWith = (variant: Variant): Effect.Effect<void> =>
  Effect.promise(() =>
    createBuilder({
      root: appRoot,
      configFile: false,
      mode: "production",
      logLevel: "silent",
      base: variant.base,
      plugins: [plover({ browserSampleRate: variant.browserSampleRate })],
    }),
  ).pipe(
    Effect.flatMap((builder) => Effect.promise(() => builder.buildApp())),
    Effect.asVoid,
  );

type Files<Needs> = Effect.Effect<readonly string[], PlatformError.PlatformError, Needs>;

const filesIn = (directory: string, extension: string): Files<FileSystem.FileSystem> => {
  const wanted = Str.endsWith(extension);
  return FileSystem.FileSystem.use((fs) => fs.readDirectory(directory, { recursive: true })).pipe(
    Effect.map(Arr.filter(wanted)),
  );
};

const textsIn = (
  directory: string,
  extension: string,
): Effect.Effect<
  Readonly<Record<string, string>>,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* texts() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const files = yield* filesIn(directory, extension);
    const read = (
      file: string,
    ): Effect.Effect<readonly [string, string], PlatformError.PlatformError> =>
      fs
        .readFileString(path.join(directory, file))
        .pipe(Effect.map((text) => [file, text] as const));
    const entries = yield* Effect.forEach(files, read, { concurrency: 1 });
    return Rec.fromEntries(entries);
  });

const localWorkerOf = (
  variant: Variant,
  modules: readonly string[],
): Effect.Effect<LocalWorker, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* local() {
    const maps = yield* textsIn(`${appRoot}/dist/ssr`, ".map");
    const clientMaps = yield* textsIn(`${appRoot}/dist/sourcemaps/client`, ".map");
    return {
      scriptName: SERVICE,
      versionId: VERSION,
      modules,
      maps,
      client: { bucketName: SERVICE, base: variant.base, maps: clientMaps },
    };
  });

const assetsFor = (
  variant: Variant,
): Effect.Effect<string, PlatformError.PlatformError, FileSystem.FileSystem> =>
  Effect.gen(function* assets() {
    const client = `${appRoot}/dist/client`;
    if (variant.base === "/") {
      return client;
    }
    const fs = yield* FileSystem.FileSystem;
    const served = `${appRoot}/dist/served`;
    yield* fs.remove(served, { recursive: true, force: true });
    yield* fs.makeDirectory(`${served}${variant.base}`, { recursive: true });
    yield* fs.copy(client, `${served}${variant.base}`);
    return served;
  });

type AppWorker = Effect.Success<typeof ploverTodo.appWorker>;

type Tail = Effect.Success<ReturnType<typeof tailWorker>>;

const miniflareOf =
  (tail: Tail, assets: string) =>
  (app: AppWorker): Miniflare =>
    new Miniflare({
      workers: [
        {
          config: {
            ...app.config,
            assets: { directory: assets, hasUserWorker: true },
            experimental: { streamingTailConsumers: [{ worker: tail.config.name }] },
          },
        },
        tail,
      ],
      unsafeRuntimeEnv: tailRuntimeEnv(),
    });

const withProbeSecret = (miniflare: Miniflare): Effect.Effect<void> =>
  Effect.promise(() => miniflare.ready).pipe(
    Effect.andThen(
      Effect.promise(() => miniflare.getSecretsStoreSecretAPI("PLOVER_PROBE_SECRET", "app")),
    ),
    Effect.flatMap((admin) => Effect.promise(() => Promise.resolve(admin().create(PROBE_VALUE)))),
    Effect.asVoid,
  );

const modulesOf = (app: AppWorker): readonly string[] =>
  pipe(
    Option.fromUndefinedOr(app.config.manifest),
    Option.map(({ modules }) => Rec.keys(modules)),
    Option.getOrElse((): readonly string[] => []),
  );

/** @hime5 plover-todo.failures.test.start-error */
type StartError = Effect.Error<ReturnType<typeof tailWorker>> | PlatformError.PlatformError;

const started = (
  variant: Variant,
): Effect.Effect<
  Readonly<{ miniflare: Miniflare; modules: readonly string[] }>,
  StartError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> =>
  Effect.gen(function* start() {
    const tail = yield* tailWorker({ serviceName: SERVICE });
    const assets = yield* assetsFor(variant);
    const app = yield* appWorker;
    const miniflare = yield* Effect.acquireRelease(
      Effect.sync(() => miniflareOf(tail, assets)(app)),
      (running) => Effect.promise(() => running.dispose()),
    );
    yield* withProbeSecret(miniflare);
    return { miniflare, modules: modulesOf(app) };
  });

/** @hime5 plover-todo.failures.test.http-defect */
const HTTP_DEFECT = 500;

/** @hime5 plover-todo.failures.test.attempts */
const ATTEMPTS = 4;

const EVERYWHERE: readonly Step[] = [
  open("failures"),
  click("#throw", thrown),
  click("#throw", thrown),
  click("#throw", thrown),
  click("#throw-id", thrown),
  click("#throw-id", thrown),
  leave(summarized),
  ...once("#die", logged("the browser command died")),
  ...once("#explode", answered("_api/Explode")),
  ...once("#collapse", answered("_api/Collapse"), respondedWith("_api/Fragile", HTTP_DEFECT)),
  {
    kind: "answer",
    pattern: "**/_api/Ping",
    answers: [
      ...Arr.replicate({ status: 502, body: "upstream a" }, ATTEMPTS),
      ...Arr.replicate({ status: 502, body: "upstream b" }, ATTEMPTS),
      { status: 404, body: "no such route" },
    ],
  },
  ...once("#ping", answered("_api/Ping", ATTEMPTS), logged("HTTP 502 Ping")),
  ...once("#ping", answered("_api/Ping", ATTEMPTS), logged("HTTP 502 Ping")),
  ...once("#ping", answered("_api/Ping"), logged("HTTP 404 Ping")),
  { kind: "rewrite", pattern: "**/_api/AddTodo", body: '{"title":5}' },
  ...once("#add", answered("_api/AddTodo"), logged("HTTP 400 AddTodo")),
  open("ticks", answered("_rpc/")),
  { kind: "answer", pattern: "**/_rpc/", answers: [{ status: 403, body: "denied" }] },
  open("ticks", logged("HTTP 403 Ticks")),
  LEAVE,
];

const IN_ENGINE: readonly Step[] = [
  open("failures"),
  click("#throw", thrown),
  LEAVE,
  ...once("#die", logged("the browser command died")),
  LEAVE,
];

const failedIn = (url: (path: string) => string): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* browsers() {
    const chrome = yield* inChrome;
    yield* walked(chrome, url, { steps: EVERYWHERE });
    yield* walked(chrome, url, {
      steps: PROBE,
      context: { extraHTTPHeaders: { [PROBE_HEADER]: PROBE_VALUE } },
    });
    const fox = yield* inFirefox;
    yield* walked(fox, url, { steps: IN_ENGINE });
    const safari = yield* inWebkit;
    yield* walked(safari, url, { steps: IN_ENGINE });
  });

const levelOf = (record: ReceivedLogRecord): string =>
  pipe(
    Option.fromNullishOr(record.severityText),
    Option.flatMap((level) => Rec.get(LEVELS, level)),
    Option.getOrElse(() => "INFO"),
  );

const rawEventOf = (record: ReceivedLogRecord, index: number): Option.Option<RawEvent> =>
  pipe(
    decodeLine(record.body),
    Option.map((line) => ({
      timestamp: index,
      metadata: {
        id: `event-${String(index)}`,
        type: "cf-worker",
        level: levelOf(record),
        service: SERVICE,
      },
      workers: { scriptName: SERVICE, scriptVersion: { id: VERSION } },
      source: line,
    })),
  );

/** @hime5 plover-todo.failures.test.received-line */
interface ReceivedLine {
  readonly line: typeof Line.Type;
  readonly level: string;
}

const lineOf = (record: ReceivedLogRecord): Option.Option<ReceivedLine> =>
  pipe(
    decodeLine(record.body),
    Option.map((line) => ({ line, level: record.severityText ?? "" })),
  );

const decodeAttributes = Schema.decodeUnknownOption(Schema.Record(Schema.String, Schema.Unknown));

const attributeOf = (line: typeof Line.Type, key: string): Option.Option<unknown> =>
  pipe(decodeAttributes(line.annotations["attributes"]), Option.flatMap(Rec.get(key)));

type Report = Effect.Success<ReturnType<typeof localIssues>>;

/** @hime5 plover-todo.failures.test.run */
interface Run {
  readonly report: Report;
  readonly lines: readonly ReceivedLine[];
  readonly clientMaps: readonly string[];
}

const reportOf = (
  variant: Variant,
  modules: readonly string[],
  records: readonly ReceivedLogRecord[],
): Effect.Effect<Run, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* report() {
    const events = pipe(records, Arr.map(rawEventOf), Arr.getSomes, Arr.map(readEventOf));
    const worker = yield* localWorkerOf(variant, modules);
    const issues = yield* localIssues(worker, SERVICE, events);
    const clientMaps = yield* filesIn(`${appRoot}/dist/client`, ".map");
    return { report: issues, lines: pipe(records, Arr.map(lineOf), Arr.getSomes), clientMaps };
  });

/** @hime5 plover-todo.failures.test.run-error */
type RunError =
  | StartError
  | Effect.Error<typeof receivedLogs>
  | Effect.Error<typeof clearTelemetry>;

const runAll = (
  variant: Variant,
  expected: (run: Run) => boolean,
): Effect.Effect<Run, RunError, FileSystem.FileSystem | Path.Path | Scope.Scope> =>
  Effect.gen(function* run() {
    yield* builtWith(variant);
    const { miniflare, modules } = yield* started(variant);
    const origin = yield* Effect.promise(() => miniflare.ready);
    yield* clearTelemetry;
    yield* failedIn((path) => new URL(`${variant.base}${path}`, origin).href);
    const latest = receivedLogs.pipe(
      Effect.flatMap((records) => reportOf(variant, modules, records)),
    );
    return yield* latest.pipe(
      Effect.repeat({ schedule: POLLED, until: expected }),
      Effect.timeoutOrElse({ duration: EXPORT, orElse: () => latest }),
    );
  });

/** @hime5 plover-todo.failures.test.issue-summary */
interface IssueSummary {
  readonly type: string;
  readonly place: string;
  readonly count: number;
  readonly suppressed: number;
  readonly messages: readonly string[];
}

type Issue = Report["issues"][number];

const placeOf = (issue: Issue): string =>
  pipe(
    issue.place,
    Option.map(({ file, line }) => `${file}:${String(line)}`),
    Option.getOrElse(() => "message"),
  );

const countedMessage = ({ message, count }: Issue["messages"][number]): string =>
  `${String(count)} ${message}`;

const summaryOf = (issue: Issue): IssueSummary => ({
  type: issue.type,
  place: placeOf(issue),
  count: issue.count,
  suppressed: issue.suppressed,
  messages: Arr.sort(pipe(issue.messages, Arr.map(countedMessage)), Str.Order),
});

/** @hime5 plover-todo.failures.test.by-text */
const BY_TEXT = Order.mapInput(Str.Order, textOf);

/** @hime5 plover-todo.failures.test.source */
type Source = Readonly<{ file: string; text: string }>;

const placeIn = ({ file, text }: Source, statement: string): string =>
  pipe(
    text,
    Str.split("\n"),
    Arr.findFirstIndex(Str.includes(statement)),
    Option.getOrThrow,
    (index) => `${file}:${String(index + FIRST_LINE)}`,
  );

const thrownIssues = (source: Source): readonly IssueSummary[] => [
  {
    type: "TypeError",
    place: placeIn(source, TYPE_ERROR_STATEMENT),
    count: 5,
    suppressed: 2,
    messages: [
      "1 Cannot read properties of undefined (reading 'meta')",
      '1 can\'t access property "meta", this is undefined',
      "1 undefined is not an object (evaluating 'this.meta')",
    ],
  },
  {
    type: "Error",
    place: placeIn(source, DIED_STATEMENT),
    count: 3,
    suppressed: 0,
    messages: ["3 the browser command died"],
  },
  {
    type: "Error",
    place: placeIn(source, GONE_STATEMENT),
    count: 2,
    suppressed: 0,
    messages: ["1 todo 1 is gone", "1 todo 2 is gone"],
  },
];

/** @hime5 plover-todo.failures.test.server-deaths */
const SERVER_DEATHS = [
  {
    message: "the todos could not be synced",
    statement: 'new Error("the todos could not be synced"',
  },
  {
    message: "the collapse command died",
    statement: 'new Error("the collapse command died")',
  },
  { message: "the fragile query died", statement: "if (collapsed) {" },
  { message: "the ticks stopped", statement: 'new Error("the ticks stopped")' },
] as const;

const diedOnServer =
  (server: Source) =>
  ({ message, statement }: (typeof SERVER_DEATHS)[number]): IssueSummary => ({
    type: "Error",
    place: placeIn(server, statement),
    count: 1,
    suppressed: 0,
    messages: [`1 ${message}`],
  });

/** @hime5 plover-todo.failures.test.fixed-issues */
const FIXED_ISSUES: readonly IssueSummary[] = [
  {
    type: "PloverServerRejected",
    place: "message",
    count: 2,
    suppressed: 0,
    messages: ["2 HTTP 502 Ping"],
  },
  {
    type: "PloverServerRejected",
    place: "message",
    count: 1,
    suppressed: 0,
    messages: ["1 HTTP 404 Ping"],
  },
  {
    type: "PloverServerRejected",
    place: "message",
    count: 1,
    suppressed: 0,
    messages: ["1 HTTP 400 AddTodo"],
  },
  {
    type: "PloverServerDenied",
    place: "message",
    count: 1,
    suppressed: 0,
    messages: ["1 HTTP 403 Ticks"],
  },
];

/** @hime5 plover-todo.failures.test.sources */
type Sources = Readonly<{ thrown: Source; server: Source }>;

const expectedIssues = (sources: Sources): readonly IssueSummary[] => {
  const died = diedOnServer(sources.server);
  const onServer = pipe(SERVER_DEATHS, Arr.map(died));
  return Arr.sort([...thrownIssues(sources.thrown), ...onServer, ...FIXED_ISSUES], BY_TEXT);
};

const contextHolds = (issue: Issue): boolean =>
  Option.exists(Option.all({ context: issue.context, place: issue.place }), ({ context, place }) =>
    Option.exists(Arr.get(context.lines, place.line - context.from), Str.isNonEmpty),
  );

const typedLines = (lines: readonly ReceivedLine[], type: string): readonly ReceivedLine[] =>
  pipe(
    lines,
    Arr.filter(({ line }) => Option.contains(attributeOf(line, "exception.type"), type)),
  );

const isWideEvent =
  (route: string) =>
  ({ line }: ReceivedLine): boolean =>
    line.message === "wide_event" && line.annotations["route"] === route;

const wideEvent = (
  lines: readonly ReceivedLine[],
  route: string,
): Option.Option<Readonly<Record<string, unknown>>> =>
  pipe(
    lines,
    Arr.findFirst(isWideEvent(route)),
    Option.map(({ line }) => line.annotations),
  );

/** @hime5 plover-todo.failures.test.logged-exception */
const LoggedException = Schema.Struct({
  "exception.type": Schema.String,
  "exception.message": Schema.String,
  "exception.stacktrace": Schema.String,
});

const decodeLogs = Schema.decodeUnknownOption(Schema.Array(Schema.Unknown));

const decodeException = Schema.decodeUnknownOption(LoggedException);

const exceptionsOf =
  (needle: string) =>
  (event: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> => ({
    hasError: event["hasError"],
    exceptions: pipe(
      decodeLogs(event["logs"]),
      Option.getOrElse((): readonly unknown[] => []),
      Arr.map((log) => decodeException(log)),
      Arr.getSomes,
      Arr.map((log) => ({
        type: log["exception.type"],
        message: log["exception.message"],
        stack: Str.includes(needle)(log["exception.stacktrace"]),
      })),
    ),
  });

const isProbeFrame = ({ file }: { readonly file: string }): boolean =>
  Str.startsWith("libs/plover")(file) && Str.endsWith("/probe.ts")(file);

const isConsoleError = ({ line, level }: ReceivedLine): boolean =>
  level === "error" && (line.message === "otlp.log" || line.message === "wide_event");

const observedOf = (
  { report, lines, clientMaps }: Run,
  variant: Variant,
): Readonly<Record<string, unknown>> => ({
  clientMaps,
  probes: pipe(
    report.probes,
    Arr.map(({ type, frames }) => ({ type, probe: pipe(frames, Arr.some(isProbeFrame)) })),
    Arr.sortWith(({ type }) => type, Str.Order),
  ),
  contexts: pipe(
    report.issues,
    Arr.filter(({ place }) => Option.isSome(place)),
    Arr.every(contextHolds),
  ),
  unmatchedSuppressed: report.unmatchedSuppressed,
  defectsInBrowser: Arr.length(typedLines(lines, "PloverServerDefect")),
  denied: Arr.map(
    typedLines(lines, "PloverServerDenied"),
    ({ line }) => line.annotations["severityNumber"],
  ),
  onConsoleError: pipe(lines, Arr.filter(isConsoleError), Arr.length),
  browserConsole: pipe(
    lines,
    Arr.filter(({ line }: ReceivedLine) => Str.includes("browser.console")(textOf(line))),
    Arr.length,
  ),
  streamDefect: Option.map(
    wideEvent(lines, `${variant.base}_rpc/`),
    exceptionsOf("the ticks stopped"),
  ),
  workerDefect: Option.map(
    wideEvent(lines, `${variant.base}_api/Explode`),
    exceptionsOf("upstream lost"),
  ),
});

/** @hime5 plover-todo.failures.test.expected-observed */
const EXPECTED_OBSERVED: Readonly<Record<string, unknown>> = {
  clientMaps: [],
  probes: [
    { type: "PloverProbeDefect", probe: true },
    { type: "TypeError", probe: true },
  ],
  contexts: true,
  unmatchedSuppressed: 0,
  defectsInBrowser: 0,
  denied: [WARN],
  onConsoleError: 0,
  browserConsole: 0,
  streamDefect: Option.some({
    hasError: true,
    exceptions: [{ type: "Error", message: "the ticks stopped", stack: true }],
  }),
  workerDefect: Option.some({
    hasError: true,
    exceptions: [{ type: "Error", message: "the todos could not be synced", stack: true }],
  }),
};

const issuesOf = (run: Run): readonly IssueSummary[] =>
  Arr.sort(pipe(run.report.issues, Arr.map(summaryOf)), BY_TEXT);

const isExpected =
  (variant: Variant, expected: readonly IssueSummary[]) =>
  (run: Run): boolean =>
    Equal.equals(observedOf(run, variant), EXPECTED_OBSERVED) &&
    Equal.equals(issuesOf(run), expected);

/** @hime5 plover-todo.failures.test.variants */
const VARIANTS: readonly (readonly [string, Variant])[] = [
  ["without a base, sending no sampled logs", { base: "/", browserSampleRate: 0 }],
  ["under a base, sending every log", { base: "/todo/", browserSampleRate: 1 }],
];

test.each(VARIANTS)(
  "every failure of the app reaches worker-logs once and is traced back to its line, %s",
  (_name, variant) =>
    Effect.gen(function* failures() {
      const fs = yield* FileSystem.FileSystem;
      const texts = yield* Effect.all(
        { thrown: fs.readFileString(THROWN_PATH), server: fs.readFileString(SERVER_PATH) },
        { concurrency: 1 },
      );
      const expected = expectedIssues({
        thrown: { file: THROWN_FILE, text: texts.thrown },
        server: { file: SERVER_FILE, text: texts.server },
      });
      const run = yield* runAll(variant, isExpected(variant, expected));

      expect(observedOf(run, variant)).toStrictEqual(EXPECTED_OBSERVED);

      expect(issuesOf(run)).toStrictEqual(expected);
    }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise),
);
