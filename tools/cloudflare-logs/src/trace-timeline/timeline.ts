import {
  Array as Arr,
  Number as Num,
  Option,
  Predicate,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";

import { isWideEvent, routeKey, stringAt } from "#/issues/index.ts";

/** @hime5 cloudflare-logs.trace-timeline.ray-attribute */
const RAY_ATTRIBUTE = "cloudflare.ray_id";

/** @hime5 cloudflare-logs.trace-timeline.script-attribute */
const SCRIPT_ATTRIBUTE = "cloudflare.script_name";

/** @hime5 cloudflare-logs.trace-timeline.browser-ray */
const BROWSER_RAY = `annotations.attributes.${RAY_ATTRIBUTE}`;

/** @hime5 cloudflare-logs.trace-timeline.span-message */
const SPAN_MESSAGE = "otlp.span";

/** @hime5 cloudflare-logs.trace-timeline.log-message */
const LOG_MESSAGE = "otlp.log";

/** @hime5 cloudflare-logs.trace-timeline.nanos-per-ms */
const NANOS_PER_MS = 1_000_000n;

/** @hime5 cloudflare-logs.trace-timeline.no-amount */
const NO_AMOUNT = 0;

/** @hime5 cloudflare-logs.trace-timeline.utc-suffix */
const UTC_SUFFIX = "Z";

/** @hime5 cloudflare-logs.trace-timeline.utc-separator */
const UTC_SEPARATOR = "T";

/**
 * @hime5 cloudflare-logs.trace-timeline.hex-id
 * @internal
 */
export const HexId = Schema.String.check(Schema.isPattern(/^[0-9a-f]{8,32}$/u));

/**
 * @hime5 cloudflare-logs.trace-timeline.layer
 * @internal
 */
export type Layer = "browser" | "edge" | "worker";

/**
 * @hime5 cloudflare-logs.trace-timeline.entry
 * @internal
 */
export interface Entry {
  readonly layer: Layer;
  readonly name: string;
  readonly startMs: number;
  readonly durationMs: number;
  readonly ray: Option.Option<string>;
}

/** @hime5 cloudflare-logs.trace-timeline.attributes */
const Attributes = Schema.Record(Schema.String, Schema.Unknown);

/**
 * @hime5 cloudflare-logs.trace-timeline.log-row
 * @internal
 */
export const LogRow = Schema.Struct({
  message: Schema.String,
  rayId: Schema.String,
  attributes: Attributes,
});

/**
 * @hime5 cloudflare-logs.trace-timeline.span-row
 * @internal
 */
export const SpanRow = Schema.Struct({
  spanName: Schema.String,
  serviceName: Schema.String,
  startTime: Schema.String,
  durationMs: Schema.Finite,
  url: Schema.String,
  attributes: Attributes,
});

type LogRowType = typeof LogRow.Type;

type SpanRowType = typeof SpanRow.Type;

const textAt = (
  attributes: Readonly<Record<string, unknown>>,
  key: string,
): Option.Option<string> => Option.filter(stringAt(attributes, key), Str.isNonEmpty);

const parsedNumber = (value: unknown): Option.Option<number> =>
  Option.flatMap(Option.liftPredicate(value, Predicate.isString), Num.parse);

const numberAt = (
  attributes: Readonly<Record<string, unknown>>,
  key: string,
): Option.Option<number> =>
  pipe(
    Rec.get(attributes, key),
    Option.flatMap((value) =>
      Option.orElse(Option.liftPredicate(value, Predicate.isNumber), () => parsedNumber(value)),
    ),
  );

const msOfNanos = (
  attributes: Readonly<Record<string, unknown>>,
  key: string,
): Option.Option<number> =>
  pipe(
    textAt(attributes, key),
    Option.flatMap((nanos) => Option.liftThrowable(BigInt)(nanos)),
    Option.map((nanos) => Number(nanos / NANOS_PER_MS)),
  );

/** @internal */
export const msOfSqlTime = (time: string): Option.Option<number> =>
  pipe(
    `${Str.replace(time, " ", UTC_SEPARATOR)}${UTC_SUFFIX}`,
    Date.parse,
    Option.liftPredicate(Number.isFinite),
  );

const rayOfRow = (row: LogRowType): Option.Option<string> => {
  if (isWideEvent(row.message)) {
    return Option.liftPredicate(row.rayId, Str.isNonEmpty);
  }
  return textAt(row.attributes, BROWSER_RAY);
};

/** @internal */
export const spanTraceIdsOf = (rows: readonly SpanRowType[]): readonly string[] =>
  pipe(
    rows,
    Arr.flatMap((row) => Option.toArray(textAt(row.attributes, "traceId"))),
    Arr.dedupe,
  );

/** @internal */
export const raysOf = (rows: readonly LogRowType[]): readonly string[] =>
  pipe(
    rows,
    Arr.flatMap((row) => Option.toArray(rayOfRow(row))),
    Arr.dedupe,
  );

/** @internal */
export const traceIdsOf = (rows: readonly LogRowType[]): readonly string[] =>
  pipe(
    rows,
    Arr.flatMap((row) => Option.toArray(textAt(row.attributes, "annotations.traceId"))),
    Arr.dedupe,
  );

const browserSpanOf = (row: LogRowType): Option.Option<Entry> =>
  Option.all({
    name: textAt(row.attributes, "annotations.spanName"),
    startMs: msOfNanos(row.attributes, "annotations.startTimeUnixNano"),
    endMs: msOfNanos(row.attributes, "annotations.endTimeUnixNano"),
  }).pipe(
    Option.map(({ name, startMs, endMs }) => ({
      layer: "browser",
      name,
      startMs,
      durationMs: endMs - startMs,
      ray: textAt(row.attributes, BROWSER_RAY),
    })),
  );

const browserLogOf = (row: LogRowType): Option.Option<Entry> =>
  Option.all({
    name: textAt(row.attributes, "annotations.eventName"),
    startMs: msOfNanos(row.attributes, "annotations.timeUnixNano"),
  }).pipe(
    Option.map(({ name, startMs }) => ({
      layer: "browser",
      name,
      startMs,
      durationMs: NO_AMOUNT,
      ray: textAt(row.attributes, BROWSER_RAY),
    })),
  );

const msAt = (row: LogRowType, key: string): number =>
  Option.getOrElse(numberAt(row.attributes, key), () => NO_AMOUNT);

const wideEventOf = (row: LogRowType): Option.Option<Entry> =>
  Option.all({
    route: textAt(row.attributes, routeKey()),
    endMs: numberAt(row.attributes, "annotations.timestampMs"),
  }).pipe(
    Option.bindTo("wide"),
    Option.let("durationMs", () => msAt(row, "annotations.durationMs")),
    Option.map(({ wide: { route, endMs }, durationMs }) => ({
      layer: "worker",
      name: pipe(
        textAt(row.attributes, "annotations.method"),
        Option.match({ onNone: () => route, onSome: (method) => `${method} ${route}` }),
      ),
      startMs: endMs - durationMs - msAt(row, "annotations.streamMs"),
      durationMs,
      ray: Option.liftPredicate(row.rayId, Str.isNonEmpty),
    })),
  );

/** @internal */
export const logEntryOf = (row: LogRowType): Option.Option<Entry> => {
  if (row.message === SPAN_MESSAGE) {
    return browserSpanOf(row);
  }
  if (row.message === LOG_MESSAGE) {
    return browserLogOf(row);
  }
  if (isWideEvent(row.message)) {
    return wideEventOf(row);
  }
  return Option.none();
};

const layerOfSpan = (row: SpanRowType): Layer =>
  Option.match(textAt(row.attributes, SCRIPT_ATTRIBUTE), {
    onNone: () => "edge",
    onSome: () => "worker",
  });

/** @internal */
export const spanEntryOf = (row: SpanRowType): Option.Option<Entry> =>
  msOfSqlTime(row.startTime).pipe(
    Option.map((startMs) => ({
      layer: layerOfSpan(row),
      name: Option.match(Option.liftPredicate(row.url, Str.isNonEmpty), {
        onNone: () => row.spanName,
        onSome: (url) => `${row.spanName} ${url}`,
      }),
      startMs,
      durationMs: row.durationMs,
      ray: textAt(row.attributes, RAY_ATTRIBUTE),
    })),
  );

/** @internal */
export const timelineOf = (entries: readonly Entry[]): readonly Entry[] =>
  Arr.sortWith(entries, ({ startMs }) => startMs, Num.Order);

/** @internal */
export const lineOf =
  (originMs: number) =>
  ({ layer, name, startMs, durationMs, ray }: Entry): string =>
    pipe(
      [
        `+${String(startMs - originMs)}ms`,
        `${String(Math.round(durationMs))}ms`,
        layer,
        name,
        ...pipe(
          ray,
          Option.map((id) => `ray=${id}`),
          Option.toArray,
        ),
      ],
      Arr.join(" "),
    );
