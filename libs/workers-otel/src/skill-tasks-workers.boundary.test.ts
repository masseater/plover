import { clearTelemetry, waitForLogs, waitForSpans } from "@r_masseater/workers-otel/vitest-otlp";
import {
  Array as Arr,
  Duration,
  Effect,
  Option,
  Predicate,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { Cause, Layer } from "effect";
import { Headers, HttpBody } from "effect/http";
import type { HttpClientError } from "effect/http/HttpClientError";
import type { HttpClientResponse } from "effect/http/HttpClientResponse";
import { build } from "vite-plus";
import type { Plugin } from "vite-plus";
import { describe, expect, test } from "vite-plus/test";

import {
  BROWSER_EXPORT,
  BROWSER_SERVICE,
  BROWSER_SOLUTIONS,
  NOTES_SOLUTIONS,
  NOTE_MODEL,
  SUMMARY_SOLUTIONS,
  VIDEO_SOLUTIONS,
} from "./skill-tasks.test.fixture.ts";

type ReceivedSpan = Effect.Success<ReturnType<typeof waitForSpans>>[number];

/** @hime5 workers-otel.test.skill-tasks-workers.entry */
const ENTRY = `${import.meta.dirname}/skill-task-worker.ts`;

/** @hime5 workers-otel.test.skill-tasks-workers.handler */
const HANDLER = `export { worker as default } from "./solution.mjs";`;

/** @hime5 workers-otel.test.skill-tasks-workers.conditions */
const CONDITIONS = ["workerd", "worker", "browser", "import", "default"];

/** @hime5 workers-otel.test.skill-tasks-workers.short-wait-millis */
const SHORT_WAIT_MILLIS = 2000;

/** @hime5 workers-otel.test.skill-tasks-workers.input-tokens */
const INPUT_TOKENS = 40;

/** @hime5 workers-otel.test.skill-tasks-workers.short-wait */
const SHORT_WAIT = Duration.millis(SHORT_WAIT_MILLIS);

/** @hime5 workers-otel.test.skill-tasks-workers.ok */
const OK = 200;

/** @hime5 workers-otel.test.skill-tasks-workers.accepted */
const ACCEPTED = 202;

/** @hime5 workers-otel.test.skill-tasks-workers.solution-service */
const SOLUTION_SERVICE = "notes";

const sourcePlugin = (source: string): Plugin => ({
  name: "skill-task-solution",
  resolveId: (id: string): string | undefined =>
    Option.getOrUndefined(Option.liftPredicate(id, (value) => value === ENTRY)),
  load: (id: string): string | undefined =>
    pipe(
      Option.liftPredicate(id, (value) => value === ENTRY),
      Option.map(() => source),
      Option.getOrUndefined,
    ),
});

const firstChunk = (output: unknown): Option.Option<string> =>
  pipe(
    Arr.ensure(output),
    Arr.head,
    Option.filter(Predicate.hasProperty("output")),
    Option.map(({ output: chunks }) => chunks),
    Option.filter(Predicate.isIterable),
    Option.flatMap((chunks) => Arr.head(Arr.fromIterable(chunks))),
    Option.filter(Predicate.hasProperty("code")),
    Option.map(({ code }) => code),
    Option.filter(Predicate.isString),
  );

const bundled = (source: string): Effect.Effect<string, Cause.NoSuchElementError> =>
  Effect.promise(() =>
    build({
      configFile: false,
      logLevel: "silent",
      plugins: [sourcePlugin(source)],
      resolve: { conditions: CONDITIONS },
      ssr: { noExternal: true, target: "webworker", resolve: { conditions: CONDITIONS } },
      build: {
        write: false,
        minify: false,
        target: "esnext",
        ssr: ENTRY,
        rolldownOptions: { external: [/^(?:cloudflare:|node:)/u], output: { format: "es" } },
      },
    }),
  ).pipe(Effect.map(firstChunk), Effect.flatMap(Effect.fromOption));

const startedWith = (content: string): ReturnType<typeof workersUnderTest.startedApp> =>
  workersUnderTest.startedApp({
    name: SOLUTION_SERVICE,
    modules: [
      { name: "worker.mjs", type: "ESModule", content: HANDLER },
      { name: "solution.mjs", type: "ESModule", content },
    ],
  });

const workerOf = Effect.fn(function* workerOf(source: string) {
  const script = yield* bundled(source);
  yield* clearTelemetry;
  return yield* startedWith(script);
});

/** @hime5 workers-otel.test.skill-tasks-workers.grade-error */
type GradeError = Effect.Error<ReturnType<typeof workerOf>> | HttpClientError;

/** @hime5 workers-otel.test.skill-tasks-workers.runtime */
type Runtime = Layer.Success<typeof workersUnderTest.localRuntime>;

/** @hime5 workers-otel.test.skill-tasks-workers.graded */
type Graded<Grade> = Effect.Effect<Grade, GradeError, Runtime>;

const spanNamed = (
  name: string,
  where: (span: ReceivedSpan) => boolean = () => true,
): Effect.Effect<Option.Option<ReceivedSpan>> =>
  waitForSpans({ where: (span) => span.name === name && where(span), timeout: SHORT_WAIT }).pipe(
    Effect.map(Arr.head),
    Effect.orElseSucceed(() => Option.none()),
  );

/** @hime5 workers-otel.test.skill-tasks-workers.notes-grade */
interface NotesGrade {
  readonly routeSpan: boolean;
  readonly nestedLoad: boolean;
}

const gradeNotes = (source: string): Graded<NotesGrade> =>
  Effect.gen(function* notes() {
    const { client } = yield* workerOf(source);
    yield* client.get("/notes/7");
    const route = yield* spanNamed(
      "GET /notes/:id",
      (span) => span.attributes["http.route"] === "/notes/:id",
    );
    const load = yield* spanNamed("notes.load", (span) =>
      Option.exists(route, ({ spanId }) => span.parentSpanId === spanId),
    );
    return { routeSpan: Option.isSome(route), nestedLoad: Option.isSome(load) };
  }).pipe(Effect.scoped);

describe("skill task: trace-workers-requests-route", () => {
  test("a traced note request is a route span with its Effect span inside", () =>
    Effect.gen(function* tracedNotes() {
      const start = yield* gradeNotes(NOTES_SOLUTIONS.start);
      const correct = yield* gradeNotes(NOTES_SOLUTIONS.correct);
      const runPromise = yield* gradeNotes(NOTES_SOLUTIONS.runPromise);
      const unnamed = yield* gradeNotes(NOTES_SOLUTIONS.unnamed);

      expect({ start, correct, runPromise, unnamed }).toStrictEqual({
        start: { routeSpan: false, nestedLoad: false },
        correct: { routeSpan: true, nestedLoad: true },
        runPromise: { routeSpan: false, nestedLoad: false },
        unnamed: { routeSpan: false, nestedLoad: false },
      });
    }).pipe(Effect.provide(workersUnderTest.localRuntime), Effect.runPromise));
});

/** @hime5 workers-otel.test.skill-tasks-workers.gateway */
const Gateway = Schema.Struct({
  gateway: Schema.Struct({
    id: Schema.String,
    metadata: Schema.Struct({ caller: Schema.String, trace_id: Schema.String }),
  }),
});

const decodeGateway = Schema.decodeUnknownOption(Gateway);

/** @hime5 workers-otel.test.skill-tasks-workers.summary-grade */
interface SummaryGrade {
  readonly callerInGateway: boolean;
  readonly traceInGateway: boolean;
}

const gradeSummary = (source: string): Graded<SummaryGrade> =>
  Effect.gen(function* summary() {
    const { client } = yield* workerOf(source);
    const response = yield* client.get("/summarize");
    const received = yield* response.json;
    const gateway = decodeGateway(received);
    const chat = yield* spanNamed(
      `chat ${NOTE_MODEL}`,
      (span) => span.attributes["gen_ai.usage.input_tokens"] === INPUT_TOKENS,
    );
    return {
      callerInGateway: Option.exists(
        gateway,
        ({ gateway: { id, metadata } }) =>
          id === "default" && metadata.caller === "notes.summarize",
      ),
      traceInGateway: Option.exists(
        Option.all({ gateway, chat }),
        ({ gateway: sent, chat: span }) =>
          pipe(sent.gateway.metadata.trace_id, Str.toLowerCase) === span.traceId,
      ),
    };
  }).pipe(Effect.scoped);

describe("skill task: trace-workers-requests-workers-ai", () => {
  test("a Workers AI call goes through the gateway with its caller and trace", () =>
    Effect.gen(function* workersAi() {
      const start = yield* gradeSummary(SUMMARY_SOLUTIONS.start);
      const correct = yield* gradeSummary(SUMMARY_SOLUTIONS.correct);
      const ignoresOptions = yield* gradeSummary(SUMMARY_SOLUTIONS.ignoresOptions);

      expect({ start, correct, ignoresOptions }).toStrictEqual({
        start: { callerInGateway: false, traceInGateway: false },
        correct: { callerInGateway: true, traceInGateway: true },
        ignoresOptions: { callerInGateway: false, traceInGateway: false },
      });
    }).pipe(Effect.provide(workersUnderTest.localRuntime), Effect.runPromise));
});

/** @hime5 workers-otel.test.skill-tasks-workers.video-grade */
interface VideoGrade {
  readonly embedAllowed: boolean;
  readonly thumbnailsAllowed: boolean;
  readonly apiSecured: boolean;
  readonly legacyKept: boolean;
}

const headerOf = (name: string, { headers }: HttpClientResponse): string =>
  Option.getOrElse(Headers.get(headers, name), () => "");

const cspOf = (response: HttpClientResponse): string =>
  headerOf("content-security-policy", response);

const gradeVideo = (source: string): Graded<VideoGrade> =>
  Effect.gen(function* video() {
    const { client } = yield* workerOf(source);
    const watch = yield* client.get("/watch");
    const api = yield* client.get("/api/videos");
    const legacy = yield* client.get("/legacy");
    return {
      embedAllowed:
        pipe(cspOf(watch), Str.includes("https://www.youtube-nocookie.com")) &&
        !Headers.has(watch.headers, "cross-origin-embedder-policy"),
      thumbnailsAllowed: pipe(cspOf(watch), Str.includes("https://i.ytimg.com")),
      apiSecured:
        headerOf("x-content-type-options", api) === "nosniff" &&
        headerOf("cross-origin-resource-policy", api) === "same-origin",
      legacyKept: cspOf(legacy) === "default-src 'self'",
    };
  }).pipe(Effect.scoped);

describe("skill task: secure-site-headers", () => {
  test("the video page keeps its embed and every response is secured", () =>
    Effect.gen(function* videoPage() {
      const start = yield* gradeVideo(VIDEO_SOLUTIONS.start);
      const correct = yield* gradeVideo(VIDEO_SOLUTIONS.correct);
      const withoutSources = yield* gradeVideo(VIDEO_SOLUTIONS.withoutSources);

      expect({ start, correct, withoutSources }).toStrictEqual({
        start: {
          embedAllowed: false,
          thumbnailsAllowed: false,
          apiSecured: false,
          legacyKept: true,
        },
        correct: {
          embedAllowed: true,
          thumbnailsAllowed: true,
          apiSecured: true,
          legacyKept: true,
        },
        withoutSources: {
          embedAllowed: false,
          thumbnailsAllowed: false,
          apiSecured: true,
          legacyKept: true,
        },
      });
    }).pipe(Effect.provide(workersUnderTest.localRuntime), Effect.runPromise));
});

/** @hime5 workers-otel.test.skill-tasks-workers.browser-grade */
interface BrowserGrade {
  readonly status: number;
  readonly logged: boolean;
}

const isBrowserSpanLog = (body: unknown): boolean =>
  Predicate.isString(body) &&
  pipe(body, Str.includes("otlp.span")) &&
  pipe(body, Str.includes("documentLoad")) &&
  pipe(body, Str.includes(BROWSER_SERVICE));

const gradeBrowser = (source: string): Graded<BrowserGrade> =>
  Effect.gen(function* browser() {
    const { client, origin } = yield* workerOf(source);
    const response = yield* client.post("/otlp/v1/traces", {
      headers: { origin },
      body: HttpBody.text(BROWSER_EXPORT, "application/json"),
    });
    const logged = yield* waitForLogs({
      where: (record) => isBrowserSpanLog(record.body),
      timeout: SHORT_WAIT,
    }).pipe(
      Effect.as(true),
      Effect.orElseSucceed(() => false),
    );
    return { status: response.status, logged };
  }).pipe(Effect.scoped);

describe("skill task: receive-browser-telemetry", () => {
  test("a browser span from the page lands in the Worker's logs", () =>
    Effect.gen(function* browserSpans() {
      const start = yield* gradeBrowser(BROWSER_SOLUTIONS.start);
      const correct = yield* gradeBrowser(BROWSER_SOLUTIONS.correct);
      const workerService = yield* gradeBrowser(BROWSER_SOLUTIONS.workerService);

      expect({ start, correct, workerService }).toStrictEqual({
        start: { status: OK, logged: false },
        correct: { status: ACCEPTED, logged: true },
        workerService: { status: ACCEPTED, logged: false },
      });
    }).pipe(Effect.provide(workersUnderTest.localRuntime), Effect.runPromise));
});
