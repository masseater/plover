import { KvNamespace } from "@alchemy.run/cloudflare-runtime/core/bindings";
import { receivedLogs, waitForLogs, waitForSpans } from "@r_masseater/workers-otel/vitest-otlp";
import { Array, Effect, Option, Predicate, String, pipe } from "effect";
import type { Cause } from "effect";
import { build } from "vite-plus";
import { expect, test } from "vite-plus/test";

type ReceivedLogRecord = Effect.Success<ReturnType<typeof waitForLogs>>[number];
type ReceivedSpan = Effect.Success<ReturnType<typeof waitForSpans>>[number];

/** @hime5 workers-otel.test.workers-tracing.worker-entry */
const WORKER_ENTRY = `${import.meta.dirname}/workers-tracing-worker-entry.ts`;

/** @hime5 workers-otel.test.workers-tracing.worker-source */
const WORKER_SOURCE = `import type { KVNamespace } from "@cloudflare/workers-types/index.ts";
import { run, withTailSampling } from "@r_masseater/workers-otel/workers-tracing/effect";
import { Array as Arr, Effect, Option, Schema, String, Tracer, pipe } from "effect";

interface Env {
  readonly CACHE: KVNamespace;
}

const taggedError = Schema.TaggedError;

class GreetingFailed extends taggedError<GreetingFailed, { readonly brand: unique symbol }>()(
  "GreetingFailed",
  { message: Schema.String },
) {}

const SERVER_ERROR = 500;
const NOT_FOUND = 404;
const TEMPORARY_REDIRECT = 307;

const saveGreeting = (env: Env, key: string): Effect.Effect<string> =>
  Effect.promise(() => env.CACHE.put(key, "hello")).pipe(
    Effect.tap(() => Effect.logInfo(\`cached \${key}\`)),
    Effect.withSpan("greeting.put"),
    Effect.as(key),
    Effect.withSpan("greeting.save", { attributes: { "greeting.key": key } }),
  );

const failGreeting = (): Effect.Effect<Response> =>
  Effect.fail(GreetingFailed.make({ message: "boom" })).pipe(
    Effect.withSpan("greeting.fail"),
    Effect.as(new Response("unreachable")),
    Effect.orElseSucceed(() => new Response("failed", { status: SERVER_ERROR })),
  );

type Route = (env: Env, request: Request) => Effect.Effect<Response>;

const answerOf = (value: unknown): Response => {
  if (value instanceof Response) {
    return value;
  }
  return new Response("missing", { status: NOT_FOUND });
};

const answerThrown = (attempt: () => Promise<Response>): Effect.Effect<Response> =>
  Effect.promise(attempt).pipe(Effect.catchDefect((thrown) => Effect.succeed(answerOf(thrown))));

const redirected = (): Response =>
  new Response("", { status: TEMPORARY_REDIRECT, headers: { location: "/login" } });

const viaGate: Route = () =>
  answerThrown(() => run(Effect.die(redirected()).pipe(Effect.withSpan("gate.check"))));

const viaMissing: Route = () =>
  answerThrown(() => run(Effect.fail({ isNotFound: true }).pipe(Effect.withSpan("entry.find"))));

const viaBroken: Route = () =>
  answerThrown(() =>
    run(Effect.die(new TypeError("kaput")).pipe(Effect.withSpan("entry.break"))),
  );

const sampled: Route = () =>
  Effect.logInfo("sampled request").pipe(
    Effect.withSpan("sample.read"),
    Effect.as(new Response("sampled")),
    withTailSampling({ service: "app", verifyMarker: true }),
  );

const continued: Route = (env) =>
  Effect.currentSpan.pipe(
    Effect.flatMap(({ traceId, spanId, sampled }) =>
      Effect.promise(() => env.CACHE.get("continued")).pipe(
        Effect.withSpan("continued.fetch", {
          parent: Tracer.externalSpan({ traceId, spanId, sampled }),
          root: true,
        }),
      ),
    ),
    Effect.withSpan("continued.page"),
    Effect.orDie,
    Effect.as(new Response("continued")),
  );

const ROUTES: readonly (readonly [string, Route])[] = [
  ["/continued", continued],
  ["/sampled", sampled],
  ["/fail", failGreeting],
  ["/gated", viaGate],
  ["/missing", viaMissing],
  ["/broken", viaBroken],
];

const greet: Route = (env, request) =>
  saveGreeting(env, pipe(new URL(request.url).pathname, String.slice("/".length))).pipe(
    Effect.map((key) => new Response(key)),
  );

const route: Route = (env, request) => {
  const { pathname } = new URL(request.url);
  return pipe(
    ROUTES,
    Arr.findFirst(([prefix]) => pipe(pathname, String.startsWith(prefix))),
    Option.match({
      onNone: () => greet(env, request),
      onSome: ([, handle]) => handle(env, request),
    }),
  );
};

export const worker = {
  fetch: (request: Request, env: Readonly<{ CACHE: KVNamespace }>): Promise<Response> =>
    run(route(env, request)),
};
`;

/** @hime5 workers-otel.test.workers-tracing.fixture-handler */
const FIXTURE_HANDLER = `export { worker as default } from "./fixture.mjs";`;

/** @hime5 workers-otel.test.workers-tracing.temporary-redirect */
const TEMPORARY_REDIRECT = 307;

/** @hime5 workers-otel.test.workers-tracing.not-found */
const NOT_FOUND = 404;

/** @hime5 workers-otel.test.workers-tracing.worker-conditions */
const WORKER_CONDITIONS = ["workerd", "worker", "browser", "import", "default"];

const resolveWorkerEntry = (id: string): string | undefined =>
  Option.getOrUndefined(Option.liftPredicate(id, (value) => value === WORKER_ENTRY));

const loadWorkerEntry = (id: string): string | undefined =>
  Option.liftPredicate(id, (value) => value === WORKER_ENTRY).pipe(
    Option.map(() => WORKER_SOURCE),
    Option.getOrUndefined,
  );

/** @hime5 workers-otel.test.workers-tracing.bundle */
const bundle = Effect.promise(() =>
  build({
    configFile: false,
    logLevel: "silent",
    plugins: [
      {
        name: "workers-tracing-virtual-entry",
        resolveId: resolveWorkerEntry,
        load: loadWorkerEntry,
      },
    ],
    resolve: { conditions: WORKER_CONDITIONS },
    ssr: { noExternal: true, target: "webworker", resolve: { conditions: WORKER_CONDITIONS } },
    build: {
      write: false,
      minify: false,
      target: "esnext",
      ssr: WORKER_ENTRY,
      rolldownOptions: { external: [/^(?:cloudflare:|node:)/u], output: { format: "es" } },
    },
  }),
).pipe(
  Effect.map((output) =>
    pipe(
      Array.head(Array.ensure(output)),
      Option.filter(Predicate.hasProperty("output")),
      Option.map((result) => result.output),
      Option.filter(Predicate.isIterable),
      Option.flatMap((chunks) => Array.head(Array.fromIterable(chunks))),
      Option.filter(Predicate.hasProperty("code")),
      Option.map((chunk) => chunk.code),
      Option.filter(Predicate.isString),
    ),
  ),
  Effect.flatMap(Effect.fromOption),
);

/** @hime5 workers-otel.test.workers-tracing.started */
const started = bundle.pipe(
  Effect.flatMap((content) =>
    workersUnderTest.startedApp({
      name: "app",
      modules: [
        { name: "worker.mjs", type: "ESModule", content: FIXTURE_HANDLER },
        { name: "fixture.mjs", type: "ESModule", content },
      ],
      bindings: [KvNamespace.local({ binding: "CACHE" })],
    }),
  ),
);

/** @hime5 workers-otel.test.workers-tracing.app */
type App = Readonly<Effect.Success<typeof started>>;

const statusOf = ({ client }: App, path: string): Effect.Effect<number> =>
  client.get(path).pipe(
    Effect.map(({ status }) => status),
    Effect.orDie,
  );

const failureLogs = (traceId: string): Effect.Effect<readonly ReceivedLogRecord[], WaitError> =>
  receivedLogs.pipe(
    Effect.map(
      Array.filter(
        (record) =>
          record.traceId === traceId &&
          Predicate.isString(record.body) &&
          pipe(record.body, String.includes("request failed")),
      ),
    ),
  );

const get = ({ client }: App, path: string): Effect.Effect<string> =>
  client.get(path).pipe(
    Effect.flatMap(({ text }) => text),
    Effect.orDie,
  );

/** @hime5 workers-otel.test.workers-tracing.wait-error */
type WaitError = Effect.Error<ReturnType<typeof waitForSpans>> | Cause.NoSuchElementError;

const oneSpan = (where: (span: ReceivedSpan) => boolean): Effect.Effect<ReceivedSpan, WaitError> =>
  waitForSpans({ where }).pipe(Effect.flatMap((spans) => Effect.fromOption(Array.head(spans))));

/** @hime5 workers-otel.test.workers-tracing.request-tree */
interface RequestTree {
  readonly root: ReceivedSpan;
  readonly put: ReceivedSpan;
  readonly kv: ReceivedSpan;
  readonly log: readonly ReceivedLogRecord[];
}

const requestTree = (key: string): Effect.Effect<RequestTree, WaitError> =>
  Effect.gen(function* tree() {
    const save = yield* oneSpan(
      (span) => span.name === "greeting.save" && span.attributes["greeting.key"] === key,
    );
    const root = yield* oneSpan(
      (span) => span.name === "fetch" && span.spanId === save.parentSpanId,
    );
    const put = yield* oneSpan(
      (span) => span.name === "greeting.put" && span.parentSpanId === save.spanId,
    );
    const kv = yield* oneSpan((span) => span.name === "kv_put" && span.parentSpanId === put.spanId);
    const log = yield* waitForLogs({
      where: (record) =>
        Predicate.isString(record.body) && pipe(record.body, String.includes(`cached ${key}`)),
    });
    return { root, put, kv, log };
  });

const laterRequest = (app: App, key: string): ReturnType<typeof waitForLogs> =>
  get(app, `/${key}`).pipe(
    Effect.andThen(
      waitForLogs({
        where: (record) =>
          Predicate.isString(record.body) && pipe(record.body, String.includes(`cached ${key}`)),
      }),
    ),
  );

test("Effect spans nest under their own request and wrap the platform's spans", () =>
  Effect.gen(function* effectSpans() {
    const app = yield* started;
    yield* Effect.all([get(app, "/first"), get(app, "/second")], { concurrency: 2 });
    const trees = yield* Effect.forEach(["first", "second"], requestTree, { concurrency: 1 });

    expect(trees).toMatchObject([
      { root: { attributes: { "url.full": `${app.origin}/first` } } },
      { root: { attributes: { "url.full": `${app.origin}/second` } } },
    ]);

    for (const { root, put, kv, log } of trees) {
      expect(kv.traceId).toBe(root.traceId);
      expect(log).toMatchObject([{ spanId: put.spanId, traceId: root.traceId }]);
    }
  }).pipe(Effect.scoped, Effect.provide(workersUnderTest.localRuntime), Effect.runPromise));

test("a span continued from its own live span by id nests under it", () =>
  Effect.gen(function* continuedSpan() {
    const app = yield* started;
    yield* get(app, "/continued");
    const page = yield* oneSpan((span) => span.name === "continued.page");
    const fetched = yield* oneSpan((span) => span.name === "continued.fetch");
    const kv = yield* oneSpan(
      (span) => span.name === "kv_get" && span.parentSpanId === fetched.spanId,
    );

    expect({ fetched, kv }).toMatchObject({
      fetched: { parentSpanId: page.spanId, traceId: page.traceId },
      kv: { traceId: page.traceId },
    });
  }).pipe(Effect.scoped, Effect.provide(workersUnderTest.localRuntime), Effect.runPromise));

test("a wide event carries the trace id of the Workers trace it belongs to", () =>
  Effect.gen(function* wideEventTrace() {
    const app = yield* started;
    yield* get(app, "/sampled");
    const read = yield* oneSpan((span) => span.name === "sample.read");
    const wide = yield* waitForLogs({
      where: (record) =>
        Predicate.isString(record.body) && pipe(record.body, String.includes("wide_event")),
    });
    const carriesTrace = pipe(
      wide,
      Array.some(
        ({ body }) =>
          Predicate.isString(body) && pipe(body, String.includes(`"traceId":"${read.traceId}"`)),
      ),
    );

    expect(carriesTrace).toBe(true);
  }).pipe(Effect.scoped, Effect.provide(workersUnderTest.localRuntime), Effect.runPromise));

test("a failed Effect marks its span as an error", () =>
  Effect.gen(function* failedSpan() {
    const app = yield* started;
    yield* get(app, "/fail");
    const spans = yield* waitForSpans({ where: (span) => span.name === "greeting.fail" });

    expect(spans).toMatchObject([
      {
        status: { code: "STATUS_CODE_ERROR" },
        attributes: { "effect.exit": "failure" },
      },
    ]);
  }).pipe(Effect.scoped, Effect.provide(workersUnderTest.localRuntime), Effect.runPromise));

test("a thrown redirect is the 307 answer, not a failure", () =>
  Effect.gen(function* redirected() {
    const app = yield* started;
    const status = yield* statusOf(app, "/gated");
    const check = yield* oneSpan((span) => span.name === "gate.check");
    yield* laterRequest(app, "after-gate");
    const logged = yield* failureLogs(check.traceId);

    expect(status).toBe(TEMPORARY_REDIRECT);
    expect(check.status).toStrictEqual({});
    expect(logged).toStrictEqual([]);
  }).pipe(Effect.scoped, Effect.provide(workersUnderTest.localRuntime), Effect.runPromise));

test("a failed notFound is the 404 answer, not a failure", () =>
  Effect.gen(function* missing() {
    const app = yield* started;
    const status = yield* statusOf(app, "/missing");
    const find = yield* oneSpan((span) => span.name === "entry.find");
    yield* laterRequest(app, "after-missing");
    const logged = yield* failureLogs(find.traceId);

    expect(status).toBe(NOT_FOUND);
    expect(find.status).toStrictEqual({});
    expect(logged).toStrictEqual([]);
  }).pipe(Effect.scoped, Effect.provide(workersUnderTest.localRuntime), Effect.runPromise));

test("a thrown error is still a failure and is logged", () =>
  Effect.gen(function* broken() {
    const app = yield* started;
    yield* statusOf(app, "/broken");
    const failed = yield* oneSpan((span) => span.name === "entry.break");
    yield* waitForLogs({
      where: (record) =>
        record.traceId === failed.traceId &&
        Predicate.isString(record.body) &&
        pipe(record.body, String.includes("request failed")),
    });

    expect(failed).toMatchObject({
      status: { code: "STATUS_CODE_ERROR" },
      attributes: { "effect.exit": "failure" },
    });
  }).pipe(Effect.scoped, Effect.provide(workersUnderTest.localRuntime), Effect.runPromise));
