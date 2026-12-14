import { SeverityNumber, SpanStatusCode, logs } from "@opentelemetry/api";
import type { Context } from "@opentelemetry/api";
import type { LogRecordProcessor, ReadWriteLogRecord } from "@opentelemetry/sdk-logs";
import type { ReadableSpan, Span, SpanProcessor } from "@opentelemetry/sdk-trace";
import {
  Array as Arr,
  Effect,
  MutableHashMap,
  MutableHashSet,
  Option,
  Predicate,
  Random,
  pipe,
} from "effect";

import {
  EXCEPTION_MESSAGE,
  EXCEPTION_STACKTRACE,
  EXCEPTION_TYPE,
  FINGERPRINT,
  SUPPRESSED_BODY,
  SUPPRESSED_COUNT,
  fingerprintOf,
} from "#/source-maps/index.ts";

import { drawOf } from "./sampling.ts";

/** @hime5 plover.filtered.dropped */
const DROPPED = ["PloverServerDefect"];

/** @hime5 plover.filtered.demoted */
const DEMOTED = ["PloverServerDenied", "PloverTransportFailure"];

/** @hime5 plover.filtered.warn-text */
const WARN_TEXT = "WARN";

/** @hime5 plover.filtered.no-suppressed */
const NO_SUPPRESSED = 0;

/** @hime5 plover.filtered.one-more */
const ONE_MORE = 1;

/** @hime5 plover.filtered.scope */
const SCOPE = "plover";

/**
 * @hime5 plover.filtered.page
 * @internal
 */
export interface Page {
  readonly sampleRate: number;
  readonly draw: number;
  readonly sent: MutableHashSet.MutableHashSet<string>;
  readonly held: MutableHashMap.MutableHashMap<string, number>;
}

/** @internal */
export const pageOf = (sampleRate: number): Effect.Effect<Page> =>
  Random.next.pipe(
    Effect.map((draw) => ({
      sampleRate,
      draw,
      sent: MutableHashSet.empty<string>(),
      held: MutableHashMap.empty<string, number>(),
    })),
  );

const textOf = (value: unknown): Option.Option<string> =>
  Option.liftPredicate(value, Predicate.isString);

const severityOf = (record: ReadWriteLogRecord): SeverityNumber =>
  Option.getOrElse(Option.fromNullishOr(record.severityNumber), () => SeverityNumber.UNSPECIFIED);

const demoted = (record: ReadWriteLogRecord, type: Option.Option<string>): void => {
  if (Option.exists(type, (name) => Arr.contains(DEMOTED, name))) {
    record.setSeverityNumber(SeverityNumber.WARN);
    record.setSeverityText(WARN_TEXT);
  }
};

const isFirst = (page: Page, record: ReadWriteLogRecord, type: Option.Option<string>): boolean => {
  const message = textOf(record.attributes[EXCEPTION_MESSAGE]);
  if (Option.isNone(message) || severityOf(record) < SeverityNumber.WARN) {
    return true;
  }
  const fingerprint = fingerprintOf({
    type: Option.getOrUndefined(type),
    message: message.value,
    stacktrace: Option.getOrUndefined(textOf(record.attributes[EXCEPTION_STACKTRACE])),
  });
  if (MutableHashSet.has(page.sent, fingerprint)) {
    MutableHashMap.modifyAt(page.held, fingerprint, (count) =>
      Option.some(Option.getOrElse(count, () => NO_SUPPRESSED) + ONE_MORE),
    );
    return false;
  }
  MutableHashSet.add(page.sent, fingerprint);
  return true;
};

const isSampled = (page: Page, traceId: string | undefined): boolean =>
  drawOf(traceId, page.draw) < page.sampleRate;

const keptLog = (page: Page, record: ReadWriteLogRecord): boolean => {
  const type = textOf(record.attributes[EXCEPTION_TYPE]);
  if (Option.exists(type, (name) => Arr.contains(DROPPED, name))) {
    return false;
  }
  demoted(record, type);
  if (!isFirst(page, record, type)) {
    return false;
  }
  const traceId = pipe(
    Option.fromNullishOr(record.spanContext),
    Option.map(({ traceId: id }) => id),
    Option.getOrUndefined,
  );
  return severityOf(record) >= SeverityNumber.WARN || isSampled(page, traceId);
};

const suppressedSent = (page: Page): void => {
  const logger = logs.getLogger(SCOPE);
  for (const [fingerprint, count] of page.held) {
    if (count > NO_SUPPRESSED) {
      logger.emit({
        severityNumber: SeverityNumber.WARN,
        severityText: WARN_TEXT,
        body: SUPPRESSED_BODY,
        attributes: { [SUPPRESSED_COUNT]: count, [FINGERPRINT]: fingerprint },
      });
    }
  }
  MutableHashMap.clear(page.held);
};

/** @internal */
export const filteredLogs = (page: Page, inner: LogRecordProcessor): LogRecordProcessor => ({
  onEmit: (record: ReadWriteLogRecord, context?: Context): void => {
    if (keptLog(page, record)) {
      inner.onEmit(record, context);
    }
  },
  forceFlush: (): Promise<void> => {
    suppressedSent(page);
    return inner.forceFlush();
  },
  shutdown: (): Promise<void> => inner.shutdown(),
});

/** @internal */
export const filteredSpans = (page: Page, inner: SpanProcessor): SpanProcessor => ({
  onStart: (span: Span, context: Context): void => {
    inner.onStart(span, context);
  },
  onEnd: (span: ReadableSpan): void => {
    const failed = span.status.code === SpanStatusCode.ERROR;
    if (failed || isSampled(page, span.spanContext().traceId)) {
      inner.onEnd(span);
    }
  },
  forceFlush: (): Promise<void> => inner.forceFlush(),
  shutdown: (): Promise<void> => inner.shutdown(),
});
