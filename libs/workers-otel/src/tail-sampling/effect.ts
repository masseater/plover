import type { Logger } from "effect";
import {
  Context,
  Effect,
  MutableRef,
  Option,
  Predicate,
  References,
  Stream,
  Tracer,
  pipe,
} from "effect";
import { HttpBody, HttpEffect, HttpServerResponse } from "effect/http";

import { isFlushed, passOnAfterFlush } from "./after-flush.ts";
import type { FlushState } from "./after-flush.ts";
import { createTailSampleBuffer } from "./buffer.ts";
import {
  formatWideEvent,
  optionalField,
  shouldFlushTailSample,
  verifyMarkerOf,
} from "./decision.ts";
import type { TailSampleBuffer, WideEvent } from "./decision.ts";
import { createOutcomeTracker } from "./outcome.ts";
import type { OutcomeSnapshot, OutcomeTracker } from "./outcome.ts";
import { initialTraceIdOf, tailSamplingTracer } from "./tracer.ts";

/** @hime5 workers-otel.tail-sampling.effect.lowest-allowed */
const LOWEST_ALLOWED = 0;

/** @hime5 workers-otel.tail-sampling.head-method */
const HEAD = "HEAD";

/** @hime5 workers-otel.tail-sampling.no-content-status */
const NO_CONTENT = 204;

/** @hime5 workers-otel.tail-sampling.reset-content-status */
const RESET_CONTENT = 205;

/** @hime5 workers-otel.tail-sampling.not-modified-status */
const NOT_MODIFIED = 304;

/** @hime5 workers-otel.tail-sampling.bodiless-statuses */
const BODILESS_STATUSES: ReadonlySet<number> = new Set([NO_CONTENT, RESET_CONTENT, NOT_MODIFIED]);

/** @hime5 workers-otel.tail-sampling.current-tail-sample-buffer */
export const CurrentTailSampleBuffer = Context.Reference<Option.Option<TailSampleBuffer>>(
  "workers-otel/CurrentTailSampleBuffer",
  { defaultValue: () => Option.none() },
);

/** @hime5 workers-otel.tail-sampling.platform-trace-id */
export const PlatformTraceId = Context.Reference<Effect.Effect<Option.Option<string>>>(
  "workers-otel/PlatformTraceId",
  { defaultValue: () => Effect.succeedNone },
);

/** @hime5 workers-otel.tail-sampling.tail-sampling-options */
export interface TailSamplingOptions {
  readonly service: string;
  readonly route?: string;
  readonly method?: string;
  readonly statusCode?: number;
  readonly slowThresholdMs?: number;
  readonly tailSampleRate?: number;
  readonly verifyMarker?: string | boolean | null | undefined;
  readonly traceId?: string;
  readonly sampleRoll?: () => number;
  readonly now?: () => number;
  readonly onFlush?: (event: WideEvent) => void;
  readonly attributes?: Readonly<Record<string, unknown>>;
}

const emitWideEvent = (
  event: WideEvent,
  onFlush: ((entry: WideEvent) => void) | undefined,
): Effect.Effect<void> => {
  if (Predicate.isNotUndefined(onFlush)) {
    return Effect.sync(() => {
      onFlush(event);
    });
  }
  return Effect.logInfo("wide_event").pipe(Effect.annotateLogs({ ...event }));
};

/** @hime5 workers-otel.tail-sampling.flush-context */
interface FlushContext {
  readonly options: TailSamplingOptions;
  readonly buffer: TailSampleBuffer;
  readonly startedAt: number;
  readonly readOutcome: () => OutcomeSnapshot;
}

/** @hime5 workers-otel.tail-sampling.timing */
type Timing = Readonly<{
  durationMs: number;
  streamMs: Option.Option<number>;
  finishedAt: number;
}>;

const buildWideEvent = (
  { options, buffer }: FlushContext,
  outcome: OutcomeSnapshot,
  timing: Timing,
): WideEvent => {
  const verifyMarker = verifyMarkerOf(options.verifyMarker);
  return formatWideEvent({
    service: options.service,
    ...optionalField("route", options.route),
    ...optionalField("method", options.method),
    ...optionalField("statusCode", outcome.statusCode),
    durationMs: timing.durationMs,
    ...optionalField("streamMs", Option.getOrUndefined(timing.streamMs)),
    hasError: outcome.hasError,
    ...optionalField("verifyMarker", Option.getOrUndefined(verifyMarker)),
    ...optionalField("traceId", Option.getOrUndefined(outcome.traceId)),
    timestampMs: timing.finishedAt,
    logs: buffer.logs(),
    spans: buffer.spans(),
    droppedLogs: buffer.droppedLogs(),
    droppedSpans: buffer.droppedSpans(),
    ...optionalField("attributes", options.attributes),
  });
};

const timingOf = (
  { options, startedAt }: FlushContext,
  { respondedAt }: OutcomeSnapshot,
  streamed: boolean,
): Timing => {
  const finishedAt = (options.now ?? Date.now)();
  const responded = Option.getOrElse(respondedAt, () => finishedAt);
  return {
    durationMs: Math.max(LOWEST_ALLOWED, responded - startedAt),
    streamMs: pipe(
      respondedAt,
      Option.filter(() => streamed),
      Option.map((at) => Math.max(LOWEST_ALLOWED, finishedAt - at)),
    ),
    finishedAt,
  };
};

const sampledEvent = (context: FlushContext, streamed: boolean): Option.Option<WideEvent> => {
  const { options } = context;
  const outcome = context.readOutcome();
  const timing = timingOf(context, outcome, streamed);
  const shouldFlush = shouldFlushTailSample({
    hasError: outcome.hasError,
    statusCode: outcome.statusCode,
    durationMs: timing.durationMs,
    ...optionalField("slowThresholdMs", options.slowThresholdMs),
    verifyMarker: options.verifyMarker,
    sampleRoll: (options.sampleRoll ?? Math.random)(),
    ...optionalField("tailSampleRate", options.tailSampleRate),
  });
  return pipe(
    Option.some(context),
    Option.filter(() => shouldFlush),
    Option.map((flushed) => buildWideEvent(flushed, outcome, timing)),
  );
};

/** @hime5 workers-otel.tail-sampling.deferred-flush */
interface DeferredFlush {
  readonly flush: Effect.Effect<void>;
  readonly unread: Effect.Effect<void>;
  readonly defer: () => void;
  readonly unlessDeferred: Effect.Effect<void>;
  readonly readState: () => FlushState;
}

const deferredFlush = (context: FlushContext): DeferredFlush => {
  const state = MutableRef.make<FlushState>("open");
  const once = (streamed: boolean): Effect.Effect<void> =>
    Effect.suspend(() => {
      if (state.pipe(MutableRef.get, isFlushed)) {
        return Effect.void;
      }
      return Option.match(sampledEvent(context, streamed), {
        onNone: () => Effect.sync(() => MutableRef.set(state, "dropped")),
        onSome: (event) => {
          MutableRef.set(state, "written");
          return emitWideEvent(event, context.options.onFlush);
        },
      });
    });
  const unread = once(false);
  return {
    flush: once(true),
    unread,
    defer: (): void => {
      MutableRef.compareAndSet(state, "open", "deferred");
    },
    unlessDeferred: Effect.suspend(() => {
      if (MutableRef.get(state) === "open") {
        return unread;
      }
      return Effect.void;
    }),
    readState: (): FlushState => MutableRef.get(state),
  };
};

const isBodyRead = (
  { method }: Readonly<{ method: string }>,
  { status, body }: HttpServerResponse.HttpServerResponse,
): boolean => method !== HEAD && !BODILESS_STATUSES.has(status) && body instanceof HttpBody.Stream;

const flushUnread =
  (pending: DeferredFlush): HttpEffect.PreResponseHandler =>
  (request, response) =>
    Effect.suspend(() => {
      if (isBodyRead(request, response)) {
        return Effect.void;
      }
      return pending.unread;
    }).pipe(Effect.as(response));

const withBody = <Success extends object>(value: Success, body: HttpBody.HttpBody): Success =>
  Object.assign(HttpServerResponse.empty(), value, { body });

/** @hime5 workers-otel.tail-sampling.sampled-stream */
type SampledStream = <Failure, Requirements>(
  stream: Stream.Stream<Uint8Array, Failure, Requirements>,
) => Stream.Stream<Uint8Array, Failure, Requirements>;

const flushAtStreamEnd =
  (pending: DeferredFlush, sampled: SampledStream) =>
  <Success>(value: Success): Effect.Effect<Success> =>
    Effect.withFiber((fiber) => {
      if (!HttpServerResponse.isHttpServerResponse(value)) {
        return Effect.succeed(value);
      }
      const { body } = value;
      if (!(body instanceof HttpBody.Stream)) {
        return Effect.succeed(value);
      }
      pending.defer();
      HttpEffect.appendPreResponseHandlerUnsafe(fiber.context, flushUnread(pending));
      const flushed = body.stream.pipe(sampled, Stream.ensuring(pending.flush));
      return Effect.succeed(
        withBody(value, HttpBody.stream(flushed, body.contentType, body.contentLength)),
      );
    });

const traceIdAtStart = (explicit: string | undefined): Effect.Effect<Option.Option<string>> =>
  Effect.all([Effect.flatten(PlatformTraceId), Effect.option(Effect.currentSpan)], {
    concurrency: 1,
  }).pipe(Effect.map(([platform, current]) => initialTraceIdOf(explicit, platform, current)));

/** @hime5 workers-otel.tail-sampling.observation */
interface Observation {
  readonly services: Context.Context<never>;
  readonly pending: DeferredFlush;
  readonly tracker: OutcomeTracker;
}

/** @hime5 workers-otel.tail-sampling.surroundings */
interface Surroundings {
  readonly traceId: Option.Option<string>;
  readonly tracer: Tracer.Tracer;
  readonly loggers: ReadonlySet<Logger.Logger<unknown, unknown>>;
}

const observe = (
  options: TailSamplingOptions,
  { traceId, tracer, loggers }: Surroundings,
): Observation => {
  const now = options.now ?? Date.now;
  const buffer = createTailSampleBuffer();
  const startedAt = now();
  const tracker = createOutcomeTracker(buffer, { status: options.statusCode, traceId }, now);
  const pending = deferredFlush({ options, buffer, startedAt, readOutcome: tracker.read });
  const logger = passOnAfterFlush(pending.readState, tracker.logger, loggers);
  const services = Context.make(
    Tracer.Tracer,
    tailSamplingTracer(tracer, buffer, tracker.recordSpanTraceId),
  ).pipe(
    Context.add(CurrentTailSampleBuffer, Option.some(buffer)),
    Context.add(References.CurrentLoggers, new Set([logger])),
  );
  return { services, pending, tracker };
};

export const withTailSampling = (
  options: TailSamplingOptions,
): (<Success, Failure, Requirements>(
  effect: Effect.Effect<Success, Failure, Requirements>,
) => Effect.Effect<Success, Failure, Requirements>) =>
  Effect.fnUntraced(function* runSampled<Success, Failure, Requirements>(
    effect: Effect.Effect<Success, Failure, Requirements>,
  ): Effect.fn.Return<Success, Failure, Requirements> {
    const traceId = yield* traceIdAtStart(options.traceId);
    const tracer = yield* Effect.tracer;
    const loggers = yield* References.CurrentLoggers;
    const { services, pending, tracker } = observe(options, { traceId, tracer, loggers });
    const sampled: SampledStream = (stream) =>
      stream.pipe(Stream.onExit(tracker.onStreamExit), Stream.provideContext(services));
    return yield* effect.pipe(
      Effect.onExit(tracker.onExit),
      Effect.provideContext(services),
      Effect.flatMap(flushAtStreamEnd(pending, sampled)),
      Effect.ensuring(pending.unlessDeferred),
    );
  });
