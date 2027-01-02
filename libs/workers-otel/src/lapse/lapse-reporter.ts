import {
  Array as Arr,
  Clock,
  Config,
  ConfigProvider,
  Context,
  Effect,
  Exit,
  Layer,
  ManagedRuntime,
  MutableHashMap,
  MutableRef,
  Option,
  Record as Rec,
  Schema,
  Tracer,
  pipe,
} from "effect";
import { FetchHttpClient, Headers, HttpTraceContext } from "effect/http";
import { OtlpExporter, OtlpSerialization, OtlpTracer } from "effect/observability";
import type { Reporter, TestCase, TestModule, TestRunEndReason } from "vite-plus/test/node";

/** @hime5 workers-otel.lapse-reporter.service */
const SERVICE = "vitest";

/** @hime5 workers-otel.lapse-reporter.nanos */
const NANOS_PER_MILLI = 1_000_000;

/** @hime5 workers-otel.lapse-reporter.batch */
const TESTS_PER_FLUSH = 1000;

const taggedError = Schema.TaggedError;

class TestFailed extends taggedError<TestFailed, { readonly brand: unique symbol }>()(
  "TestFailed",
  { message: Schema.String },
) {}

/** @hime5 workers-otel.lapse-reporter.traces-only */
const tracesOnly = ConfigProvider.fromUnknown({ OTEL_TRACES_EXPORTER: "otlp" });

/** @hime5 workers-otel.lapse-reporter.exporting */
const exporting = OtlpTracer.layerFromConfig({ resource: { serviceName: SERVICE } }).pipe(
  Layer.provide(OtlpSerialization.layerJson),
  Layer.provide(FetchHttpClient.layer),
  Layer.provide(ConfigProvider.layerAdd(tracesOnly)),
);

/** @hime5 workers-otel.lapse-reporter.run */
interface TracedRun {
  readonly runtime: ManagedRuntime.ManagedRuntime<OtlpExporter.Flusher, never>;
  readonly tracer: Tracer.Tracer;
  readonly root: Tracer.Span;
  readonly modules: MutableHashMap.MutableHashMap<string, Tracer.Span>;
}

/** @hime5 workers-otel.lapse-reporter.opening */
interface Opening {
  readonly name: string;
  readonly parent: Option.Option<Tracer.AnySpan>;
  readonly startTime: bigint;
}

/** @hime5 workers-otel.lapse-reporter.attributes */
type Attributes = Readonly<Record<string, string | number | boolean>>;

const nanosOf = (millis: number): bigint => BigInt(Math.round(millis * NANOS_PER_MILLI));

const opened = (tracer: Tracer.Tracer, { name, parent, startTime }: Opening): Tracer.Span =>
  tracer.span({
    name,
    parent,
    startTime,
    annotations: Context.empty(),
    links: [],
    kind: "internal",
    root: Option.isNone(parent),
    sampled: true,
  });

const described = (span: Tracer.Span, attributes: Attributes): Effect.Effect<void> =>
  Effect.sync(() => {
    for (const [key, value] of Rec.toEntries(attributes)) {
      span.attribute(key, value);
    }
  });

const failedWith = (errors: readonly { readonly message: string }[]): Exit.Exit<void, TestFailed> =>
  pipe(
    Arr.head(errors),
    Option.match({
      onNone: () => Exit.void,
      onSome: ({ message }) => Exit.fail(TestFailed.make({ message })),
    }),
  );

const testWritten = Effect.fnUntraced(function* testWritten(
  run: TracedRun,
  parent: Tracer.Span,
  test: TestCase,
) {
  const { state, errors = [] } = test.result();
  const diagnostic = Option.fromNullishOr(test.diagnostic());
  if (Option.isNone(diagnostic)) {
    return;
  }
  const { startTime, duration, retryCount } = diagnostic.value;
  const span = opened(run.tracer, {
    name: "vitest.test",
    parent: Option.some(parent),
    startTime: nanosOf(startTime),
  });
  yield* described(span, {
    "vitest.test.name": test.fullName,
    "vitest.test.state": state,
    "vitest.test.retry_count": retryCount,
    "code.file.path": test.module.moduleId,
  });
  span.end(nanosOf(startTime + duration), failedWith(errors));
});

const moduleAttributes = (module: TestModule): Attributes => {
  const spent = module.diagnostic();
  return {
    "code.file.path": module.moduleId,
    "vitest.project.name": module.project.name,
    "vitest.module.state": module.state(),
    "vitest.module.environment_ms": spent.environmentSetupDuration,
    "vitest.module.prepare_ms": spent.prepareDuration,
    "vitest.module.setup_ms": spent.setupDuration,
    "vitest.module.collect_ms": spent.collectDuration,
    "vitest.module.tests_ms": spent.duration,
  };
};

const moduleOpened = Effect.fnUntraced(function* moduleOpened(
  run: TracedRun,
  module: TestModule,
): Effect.fn.Return<void> {
  const startTime = yield* Clock.currentTimeNanos;
  const parent = Option.some(run.root);
  const span = opened(run.tracer, { name: "vitest.module", parent, startTime });
  MutableHashMap.set(run.modules, module.id, span);
});

const moduleWritten = Effect.fnUntraced(function* moduleWritten(
  run: TracedRun,
  module: TestModule,
): Effect.fn.Return<void> {
  const found = MutableHashMap.get(run.modules, module.id);
  if (Option.isNone(found)) {
    return;
  }
  const now = yield* Clock.currentTimeNanos;
  MutableHashMap.remove(run.modules, module.id);
  yield* described(found.value, moduleAttributes(module));
  found.value.end(now, failedWith(module.errors()));
  const { flush } = yield* Effect.promise(() => run.runtime.runPromise(OtlpExporter.Flusher));
  yield* Effect.forEach(
    Arr.chunksOf([...module.children.allTests()], TESTS_PER_FLUSH),
    (tests) =>
      Effect.forEach(tests, (test) => testWritten(run, found.value, test), {
        concurrency: 1,
        discard: true,
      }).pipe(Effect.andThen(flush)),
    { concurrency: 1, discard: true },
  );
});

/** @hime5 workers-otel.lapse-reporter.caller */
const caller = Config.option(Config.String("TRACEPARENT")).pipe(
  Effect.map(
    Option.flatMap((traceparent) =>
      HttpTraceContext.fromHeaders(Headers.fromInput({ traceparent })),
    ),
  ),
  Effect.orDie,
);

/** @hime5 workers-otel.lapse-reporter.endpoint */
const endpoint = Config.option(Config.String("OTEL_EXPORTER_OTLP_ENDPOINT")).pipe(Effect.orDie);

/** @hime5 workers-otel.lapse-reporter.started */
const started: Effect.Effect<Option.Option<TracedRun>> = Effect.gen(function* startedRun() {
  const runtime = ManagedRuntime.make(exporting);
  const tracer = yield* Effect.promise(() => runtime.runPromise(Tracer.Tracer));
  const root = opened(tracer, {
    name: "vitest.test_run",
    parent: yield* caller,
    startTime: yield* Clock.currentTimeNanos,
  });
  const modules = MutableHashMap.empty<string, Tracer.Span>();
  return Option.some({ runtime, tracer, root, modules });
});

const ended = Effect.fnUntraced(function* ended(
  run: TracedRun,
  reason: TestRunEndReason,
): Effect.fn.Return<void> {
  const now = yield* Clock.currentTimeNanos;
  yield* described(run.root, { "vitest.test_run.reason": reason });
  run.root.end(now, Exit.void);
  yield* run.runtime.disposeEffect;
});

/** @hime5 workers-otel.lapse-reporter.current */
const current = MutableRef.make(Option.none<TracedRun>());

const during = (use: (run: TracedRun) => Effect.Effect<void>): Effect.Effect<void> =>
  Effect.suspend(() =>
    pipe(MutableRef.get(current), Option.match({ onNone: () => Effect.void, onSome: use })),
  );

/** @hime5 workers-otel.lapse-reporter.tracing-reporter */
export const tracingReporter: Reporter = {
  onTestRunStart: () =>
    endpoint.pipe(
      Effect.flatMap(Option.match({ onNone: () => Effect.succeedNone, onSome: () => started })),
      Effect.tap((run) => Effect.sync(() => MutableRef.set(current, run))),
      Effect.asVoid,
      Effect.runPromise,
    ),
  onTestModuleQueued: (module) => Effect.runPromise(during((run) => moduleOpened(run, module))),
  onTestModuleEnd: (module) => Effect.runPromise(during((run) => moduleWritten(run, module))),
  onTestRunEnd: (_modules, _errors, reason) =>
    Effect.runPromise(during((run) => ended(run, reason))),
};
