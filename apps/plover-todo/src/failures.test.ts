import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { plover } from "@masseater.dev/plover/vite";
import { clearTelemetry, waitForLogs } from "@r_masseater/workers-otel/vitest-otlp";
import type { ReceivedLogRecord } from "@r_masseater/workers-otel/vitest-otlp";
import { tailRuntimeEnv, tailWorker } from "@r_masseater/workers-otel/vitest-otlp/workers";
import { localIssues, readEventOf } from "cloudflare-logs/issues";
import type { LocalWorker, RawEvent } from "cloudflare-logs/issues";
import {
  Array as Arr,
  Duration,
  Effect,
  FileSystem,
  Match,
  Option,
  Order,
  Path,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError, Scope } from "effect";
import { Miniflare } from "miniflare";
import { chromium, firefox, webkit } from "playwright-core";
import type { Browser, BrowserType, LaunchOptions, Page, Route } from "playwright-core";
import { createBuilder } from "vite-plus";
import { expect, test } from "vite-plus/test";

const { appRoot, appWorker } = ploverTodo;

/** @hime5 plover-todo.failures.test.service */
const SERVICE = "plover-todo";

/** @hime5 plover-todo.failures.test.version */
const VERSION = "local";

/** @hime5 plover-todo.failures.test.probe-value */
const PROBE_VALUE = "plover-todo-probe-secret-for-tests-only";

/** @hime5 plover-todo.failures.test.probe-header */
const PROBE_HEADER = "x-plover-probe";

/** @hime5 plover-todo.failures.test.settle-milliseconds */
const SETTLE_MILLISECONDS = 1500;

/** @hime5 plover-todo.failures.test.left-milliseconds */
const LEFT_MILLISECONDS = 5000;

/** @hime5 plover-todo.failures.test.export-seconds */
const EXPORT_SECONDS = 30;

/** @hime5 plover-todo.failures.test.export */
const EXPORT = Duration.seconds(EXPORT_SECONDS);

/** @hime5 plover-todo.failures.test.logs-sent */
const LOGS_SENT = "_otlp/v1/logs";

/** @hime5 plover-todo.failures.test.hidden */
const HIDDEN = `
Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
document.dispatchEvent(new Event("visibilitychange"));
`;

/** @hime5 plover-todo.failures.test.repository */
const REPOSITORY = new URL("../../../", import.meta.url).pathname;

const sourceOf = (file: string): string =>
  Str.replace(REPOSITORY, "")(new URL(file, import.meta.url).pathname);

/** @hime5 plover-todo.failures.test.thrown-file */
const THROWN_FILE = sourceOf("./failures/thrown.ts");

/** @hime5 plover-todo.failures.test.server-file */
const SERVER_FILE = sourceOf("./failures.server.ts");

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
            env: {
              PLOVER_PROBE_SECRET: {
                type: "secrets-store-secret",
                storeId: "plover-todo",
                secretName: "probe",
              },
            },
            experimental: { streamingTailConsumers: [{ worker: tail.config.name }] },
          },
        },
        tail,
      ],
      unsafeRuntimeEnv: tailRuntimeEnv,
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

/** @hime5 plover-todo.failures.test.settled */
const settled = Effect.sleep(SETTLE_MILLISECONDS);

/** @hime5 plover-todo.failures.test.answer */
interface Answer {
  readonly status: number;
  readonly body: string;
}

/** @hime5 plover-todo.failures.test.step */
type Step =
  | { readonly kind: "open"; readonly path: string }
  | { readonly kind: "click"; readonly selector: string }
  | { readonly kind: "answer"; readonly pattern: string; readonly answers: readonly Answer[] }
  | { readonly kind: "rewrite"; readonly pattern: string; readonly body: string }
  | { readonly kind: "leave" };

const open = (path: string): Step => ({ kind: "open", path });

const click = (selector: string): Step => ({ kind: "click", selector });

/** @hime5 plover-todo.failures.test.leave */
const LEAVE: Step = { kind: "leave" };

const once = (selector: string): readonly Step[] => [open("failures"), click(selector)];

/** @hime5 plover-todo.failures.test.unanswered */
const UNANSWERED: Answer = { status: 404, body: "" };

const answering = (answers: readonly Answer[]): ((route: Route) => Promise<void>) => {
  const sent = { count: 0 };
  return (route) => {
    const next = Arr.get(answers, sent.count);
    sent.count += 1;
    return route.fulfill(Option.getOrElse(next, () => UNANSWERED));
  };
};

const left = (page: Page): Effect.Effect<void> =>
  Effect.tryPromise({
    try: () =>
      Promise.all([
        page.waitForResponse((response) => Str.endsWith(LOGS_SENT)(response.url()), {
          timeout: LEFT_MILLISECONDS,
        }),
        page.evaluate(HIDDEN),
      ]),
    catch: () => "nothing was sent",
  }).pipe(Effect.ignore);

const taken =
  (page: Page, url: (path: string) => string) =>
  (step: Step): Effect.Effect<void> =>
    Match.value(step).pipe(
      Match.discriminatorsExhaustive("kind")({
        open: ({ path }) =>
          Effect.promise(() => page.goto(url(path), { waitUntil: "networkidle" })).pipe(
            Effect.andThen(settled),
          ),
        click: ({ selector }) =>
          Effect.promise(() => page.click(selector)).pipe(Effect.andThen(settled)),
        answer: ({ pattern, answers }) =>
          Effect.promise(() => page.route(pattern, answering(answers))),
        rewrite: ({ pattern, body }) =>
          Effect.promise(() => page.route(pattern, (route) => route.continue({ postData: body }))),
        leave: () => left(page),
      }),
    );

/** @hime5 plover-todo.failures.test.attempts */
const ATTEMPTS = 4;

const EVERYWHERE: readonly Step[] = [
  open("failures"),
  click("#throw"),
  click("#throw"),
  click("#throw"),
  click("#throw-id"),
  click("#throw-id"),
  LEAVE,
  ...once("#die"),
  ...once("#explode"),
  ...once("#collapse"),
  {
    kind: "answer",
    pattern: "**/_api/Ping",
    answers: [
      ...Arr.replicate({ status: 502, body: "upstream a" }, ATTEMPTS),
      ...Arr.replicate({ status: 502, body: "upstream b" }, ATTEMPTS),
      { status: 404, body: "no such route" },
    ],
  },
  ...once("#ping"),
  ...once("#ping"),
  ...once("#ping"),
  { kind: "rewrite", pattern: "**/_api/AddTodo", body: '{"title":5}' },
  ...once("#add"),
  open("ticks"),
  { kind: "answer", pattern: "**/_rpc/", answers: [{ status: 403, body: "denied" }] },
  open("ticks"),
  LEAVE,
];

const IN_ENGINE: readonly Step[] = [
  open("failures"),
  click("#throw"),
  LEAVE,
  ...once("#die"),
  LEAVE,
];

const PROBED: readonly Step[] = [open("_plover/probe"), LEAVE];

/** @hime5 plover-todo.failures.test.walk */
interface Walk {
  readonly steps: readonly Step[];
  readonly headers?: Readonly<Record<string, string>>;
}

const walked = (
  browser: Browser,
  url: (path: string) => string,
  { steps, headers = {} }: Walk,
): Effect.Effect<void> =>
  Effect.acquireUseRelease(
    Effect.promise(() => browser.newContext({ extraHTTPHeaders: headers })),
    (context) =>
      Effect.promise(() => context.newPage()).pipe(
        Effect.flatMap((page) =>
          Effect.forEach(steps, taken(page, url), { concurrency: 1, discard: true }),
        ),
      ),
    (context) => Effect.promise(() => context.close()),
  );

const launched = (
  type: BrowserType,
  options: LaunchOptions,
): Effect.Effect<Browser, never, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.promise(() => type.launch(options)),
    (browser) => Effect.promise(() => browser.close()),
  );

const failedIn = (url: (path: string) => string): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* browsers() {
    const chrome = yield* launched(chromium, { channel: "chrome" });
    yield* walked(chrome, url, { steps: EVERYWHERE });
    yield* walked(chrome, url, { steps: PROBED, headers: { [PROBE_HEADER]: PROBE_VALUE } });
    const fox = yield* launched(firefox, {});
    yield* walked(fox, url, { steps: IN_ENGINE });
    const safari = yield* launched(webkit, {});
    yield* walked(safari, url, { steps: IN_ENGINE });
  });

/** @hime5 plover-todo.failures.test.received */
const received = waitForLogs({ where: () => true, timeout: EXPORT });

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
type RunError = StartError | Effect.Error<typeof received>;

const runAll = (
  variant: Variant,
): Effect.Effect<Run, RunError, FileSystem.FileSystem | Path.Path | Scope.Scope> =>
  Effect.gen(function* run() {
    yield* builtWith(variant);
    const { miniflare, modules } = yield* started(variant);
    const origin = yield* Effect.promise(() => miniflare.ready);
    yield* clearTelemetry;
    yield* failedIn((path) => new URL(`${variant.base}${path}`, origin).href);
    yield* settled;
    const records = yield* received;
    return yield* reportOf(variant, modules, records);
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

/** @hime5 plover-todo.failures.test.expected-issues */
const EXPECTED_ISSUES: readonly IssueSummary[] = [
  {
    type: "TypeError",
    place: `${THROWN_FILE}:23`,
    count: 5,
    suppressed: 2,
    messages: [
      "1 Cannot read properties of undefined (reading 'meta')",
      '1 can\'t access property "meta", e is undefined',
      "1 undefined is not an object (evaluating 'e.meta')",
    ],
  },
  {
    type: "Error",
    place: `${THROWN_FILE}:55`,
    count: 3,
    suppressed: 0,
    messages: ["3 the browser command died"],
  },
  {
    type: "Error",
    place: `${THROWN_FILE}:46`,
    count: 2,
    suppressed: 0,
    messages: ["1 todo 1 is gone", "1 todo 2 is gone"],
  },
  {
    type: "PloverServerRejected",
    place: "message",
    count: 2,
    suppressed: 0,
    messages: ["2 HTTP 502 Ping"],
  },
  {
    type: "Error",
    place: `${SERVER_FILE}:32`,
    count: 1,
    suppressed: 0,
    messages: ["1 the todos could not be synced"],
  },
  {
    type: "Error",
    place: `${SERVER_FILE}:18`,
    count: 1,
    suppressed: 0,
    messages: ["1 the collapse command died"],
  },
  {
    type: "Error",
    place: `${SERVER_FILE}:58`,
    count: 1,
    suppressed: 0,
    messages: ["1 the fragile query died"],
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
    type: "Error",
    place: `${SERVER_FILE}:85`,
    count: 1,
    suppressed: 0,
    messages: ["1 the ticks stopped"],
  },
  {
    type: "PloverServerDenied",
    place: "message",
    count: 1,
    suppressed: 0,
    messages: ["1 HTTP 403 Ticks"],
  },
];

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
  Str.startsWith("libs/plover/src/")(file) && Str.endsWith("/probe.ts")(file);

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

/** @hime5 plover-todo.failures.test.variants */
const VARIANTS: readonly (readonly [string, Variant])[] = [
  ["without a base, sending no sampled logs", { base: "/", browserSampleRate: 0 }],
  ["under a base, sending every log", { base: "/todo/", browserSampleRate: 1 }],
];

test.each(VARIANTS)(
  "every failure of the app reaches worker-logs once and is traced back to its line, %s",
  (_name, variant) =>
    Effect.gen(function* failures() {
      const run = yield* runAll(variant);

      expect(observedOf(run, variant)).toStrictEqual({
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
      });

      const issues = pipe(run.report.issues, Arr.map(summaryOf));

      expect(Arr.sort(issues, BY_TEXT)).toStrictEqual(Arr.sort(EXPECTED_ISSUES, BY_TEXT));
    }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise),
);
