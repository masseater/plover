import { localRuntime, servedWorker } from "@r_masseater/kelvorin/worker";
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
import type { Cause } from "effect";
import { Headers, HttpBody } from "effect/http";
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

const startedWith = (content: string): ReturnType<typeof servedWorker> =>
  servedWorker({
    name: SOLUTION_SERVICE,
    tracedAs: SOLUTION_SERVICE,
    compatibility: { date: "2026-11-17", flags: [] },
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

type WaitFailure = Exclude<
  Effect.Error<ReturnType<typeof waitForSpans>>,
  { readonly _tag: "TelemetryNotReceived" }
>;

const spanNamed = (
  name: string,
  where: (span: ReceivedSpan) => boolean = () => true,
): Effect.Effect<Option.Option<ReceivedSpan>, WaitFailure> =>
  waitForSpans({ where: (span) => span.name === name && where(span), timeout: SHORT_WAIT }).pipe(
    Effect.map(Arr.head),
    Effect.catchTag("TelemetryNotReceived", () => Effect.succeedNone),
  );

const gradeNotes = Effect.fn(function* gradeNotes(source: string) {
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
}, Effect.scoped);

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
    }).pipe(Effect.provide(localRuntime), Effect.runPromise));
});

/** @hime5 workers-otel.test.skill-tasks-workers.gateway */
const Gateway = Schema.Struct({
  gateway: Schema.Struct({
    id: Schema.String,
    metadata: Schema.Struct({ caller: Schema.String, trace_id: Schema.String }),
  }),
});

const decodeGateway = Schema.decodeUnknownOption(Gateway);

const gradeSummary = Effect.fn(function* gradeSummary(source: string) {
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
      ({ gateway: { id, metadata } }) => id === "default" && metadata.caller === "notes.summarize",
    ),
    traceInGateway: Option.exists(
      Option.all({ gateway, chat }),
      ({ gateway: sent, chat: span }) =>
        pipe(sent.gateway.metadata.trace_id, Str.toLowerCase) === span.traceId,
    ),
  };
}, Effect.scoped);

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
    }).pipe(Effect.provide(localRuntime), Effect.runPromise));
});

const headerOf = (name: string, { headers }: HttpClientResponse): string =>
  Option.getOrElse(Headers.get(headers, name), () => "");

const cspOf = (response: HttpClientResponse): string =>
  headerOf("content-security-policy", response);

const gradeVideo = Effect.fn(function* gradeVideo(source: string) {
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
}, Effect.scoped);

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
    }).pipe(Effect.provide(localRuntime), Effect.runPromise));
});

const isBrowserSpanLog = (body: unknown): boolean =>
  Predicate.isString(body) &&
  pipe(body, Str.includes("otlp.span")) &&
  pipe(body, Str.includes("documentLoad")) &&
  pipe(body, Str.includes(BROWSER_SERVICE));

const gradeBrowser = Effect.fn(function* gradeBrowser(source: string) {
  const { client, url } = yield* workerOf(source);
  const response = yield* client.post("/otlp/v1/traces", {
    headers: { origin: url.origin },
    body: HttpBody.text(BROWSER_EXPORT, "application/json"),
  });
  const logged = yield* waitForLogs({
    where: (record) => isBrowserSpanLog(record.body),
    timeout: SHORT_WAIT,
  }).pipe(
    Effect.as(true),
    Effect.catchTag("TelemetryNotReceived", () => Effect.succeed(false)),
  );
  return { status: response.status, logged };
}, Effect.scoped);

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
    }).pipe(Effect.provide(localRuntime), Effect.runPromise));
});
