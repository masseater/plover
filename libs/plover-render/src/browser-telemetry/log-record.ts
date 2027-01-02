import { Array as Arr, Option, Predicate, Record as Rec, pipe } from "effect";
import { OtlpResource } from "effect/observability";
import type { OtlpLogger } from "effect/observability";
import type { AnySpan } from "effect/Tracer";

/**
 * @hime5 plover.log-record.severity
 * @internal
 */
export const SEVERITY = { debug: 5, info: 9, warn: 13, error: 17 } as const;

/** @hime5 plover.log-record.nanos-per-milli */
const NANOS_PER_MILLI = 1_000_000;

/**
 * @hime5 plover.log-record.attributes
 * @internal
 */
export type Attributes = Readonly<Record<string, unknown>>;

/**
 * @hime5 plover.log-record.log-record
 * @internal
 */
export interface LogRecord extends OtlpLogger.LogRecord {
  readonly eventName?: string | undefined;
}

/**
 * @hime5 plover.log-record.browser-event
 * @internal
 */
export interface BrowserEvent {
  readonly eventName?: string;
  readonly attributes: Attributes;
  readonly severity?: (typeof SEVERITY)[keyof typeof SEVERITY];
  readonly severityText?: string;
  readonly body?: string;
  readonly at?: number | undefined;
  readonly span?: Option.Option<AnySpan>;
}

/**
 * @hime5 plover.log-record.emit
 * @internal
 */
export type Emit = (event: BrowserEvent) => void;

/** @hime5 plover.log-record.page-start */
const PAGE_START = performance.timeOrigin;

/** @internal */
export const nanosOf = (sincePageStart: number): bigint =>
  BigInt(Math.round((PAGE_START + sincePageStart) * NANOS_PER_MILLI));

const anyValueOf = (value: unknown): OtlpResource.AnyValue => {
  if (Arr.isArray(value)) {
    return { arrayValue: { values: pipe(value, Arr.map(anyValueOf)) } };
  }
  if (Predicate.isObject(value)) {
    const values = pipe(
      Rec.toEntries(value),
      Arr.map(([key, held]) => ({ key, value: anyValueOf(held) })),
    );
    return { kvlistValue: { values } };
  }
  return OtlpResource.unknownToAttributeValue(value);
};

/** @internal */
export const keyValuesOf = (attributes: Attributes): OtlpResource.KeyValue[] =>
  pipe(
    Rec.toEntries(attributes),
    Arr.filter(([, value]) => Predicate.isNotNullish(value)),
    Arr.map(([key, value]) => ({ key, value: anyValueOf(value) })),
  );

const bodyOf = (body: string | undefined): Partial<LogRecord> =>
  Option.match(Option.fromUndefinedOr(body), {
    onNone: () => ({}),
    onSome: (stringValue) => ({ body: { stringValue } }),
  });

const severityTextOf = (text: string | undefined): Partial<LogRecord> =>
  Option.match(Option.fromUndefinedOr(text), {
    onNone: () => ({}),
    onSome: (severityText) => ({ severityText }),
  });

const spanIdsOf = (span: Option.Option<AnySpan>): Partial<LogRecord> =>
  Option.match(span, {
    onNone: () => ({}),
    onSome: ({ traceId, spanId }) => ({ traceId, spanId }),
  });

/** @internal */
export const recordOf = (event: BrowserEvent, now: number): LogRecord => {
  const { eventName, attributes, severityText, body, at } = event;
  const { severity = SEVERITY.info, span = Option.none() } = event;
  return {
    eventName,
    timeUnixNano: String(nanosOf(at ?? now)),
    observedTimeUnixNano: String(nanosOf(now)),
    severityNumber: severity,
    ...severityTextOf(severityText),
    ...bodyOf(body),
    attributes: keyValuesOf(attributes),
    droppedAttributesCount: 0,
    ...spanIdsOf(span),
  };
};

/** @internal */
export const textAt =
  (key: string) =>
  ({ attributes }: Pick<LogRecord, "attributes">): Option.Option<string> =>
    pipe(
      attributes,
      Arr.findFirst((attribute) => attribute.key === key),
      Option.flatMap(({ value }) => Option.fromNullishOr(value.stringValue)),
    );
