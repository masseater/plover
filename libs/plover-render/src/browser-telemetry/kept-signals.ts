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
import type { OtlpTracer } from "effect/observability";

import {
  EXCEPTION_MESSAGE,
  EXCEPTION_STACKTRACE,
  EXCEPTION_TYPE,
  FINGERPRINT,
  SUPPRESSED_BODY,
  SUPPRESSED_COUNT,
  fingerprintOf,
} from "#/source-maps/index.ts";

import { SEVERITY, textAt } from "./log-record.ts";
import type { BrowserEvent, LogRecord } from "./log-record.ts";
import { drawOf } from "./sampling.ts";

/** @hime5 plover.kept-signals.dropped */
const DROPPED = ["PloverServerDefect"];

/** @hime5 plover.kept-signals.demoted */
const DEMOTED = ["PloverServerDenied", "PloverTransportFailure"];

/** @hime5 plover.kept-signals.warn-text */
const WARN_TEXT = "WARN";

/** @hime5 plover.kept-signals.error-status */
const ERROR_STATUS = 2;

/** @hime5 plover.kept-signals.no-suppressed */
const NO_SUPPRESSED = 0;

/** @hime5 plover.kept-signals.one-more */
const ONE_MORE = 1;

/**
 * @hime5 plover.kept-signals.page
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

const isOneOf = (names: readonly string[], type: Option.Option<string>): boolean =>
  Option.exists(type, (name) => Arr.contains(names, name));

const isSevere = ({ severityNumber = SEVERITY.info }: LogRecord): boolean =>
  severityNumber >= SEVERITY.warn;

const isFirst = (page: Page, record: LogRecord): boolean => {
  const message = textAt(EXCEPTION_MESSAGE)(record);
  if (Option.isNone(message) || !isSevere(record)) {
    return true;
  }
  const fingerprint = fingerprintOf({
    type: Option.getOrUndefined(textAt(EXCEPTION_TYPE)(record)),
    message: message.value,
    stacktrace: Option.getOrUndefined(textAt(EXCEPTION_STACKTRACE)(record)),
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

const isSampled = ({ draw, sampleRate }: Page, traceId: string | undefined): boolean =>
  drawOf(traceId, draw) < sampleRate;

const demoted = (record: LogRecord, type: Option.Option<string>): LogRecord => {
  if (isOneOf(DEMOTED, type)) {
    return { ...record, severityNumber: SEVERITY.warn, severityText: WARN_TEXT };
  }
  return record;
};

const traceIdOf = ({ traceId }: LogRecord): string | undefined =>
  Option.getOrUndefined(Option.liftPredicate(traceId, Predicate.isString));

/** @internal */
export const keptLog =
  (page: Page) =>
  (written: LogRecord): Option.Option<LogRecord> => {
    const type = textAt(EXCEPTION_TYPE)(written);
    if (isOneOf(DROPPED, type)) {
      return Option.none();
    }
    return pipe(
      Option.some(demoted(written, type)),
      Option.filter((record) => isFirst(page, record)),
      Option.filter((record) => isSevere(record) || isSampled(page, traceIdOf(record))),
    );
  };

/** @internal */
export const isKeptSpan = (page: Page, { status, traceId }: OtlpTracer.OtlpSpan): boolean =>
  status.code === ERROR_STATUS || isSampled(page, traceId);

/** @internal */
export const suppressedOf = (page: Page): readonly BrowserEvent[] => {
  const events = pipe(
    [...page.held],
    Arr.map(([fingerprint, count]) => ({
      severity: SEVERITY.warn,
      severityText: WARN_TEXT,
      body: SUPPRESSED_BODY,
      attributes: { [SUPPRESSED_COUNT]: count, [FINGERPRINT]: fingerprint },
    })),
  );
  MutableHashMap.clear(page.held);
  return events;
};
