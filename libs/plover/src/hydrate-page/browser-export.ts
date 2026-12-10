import { ExportResultCode } from "@opentelemetry/core";
import type { ExportResult } from "@opentelemetry/core";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { JsonLogsSerializer, JsonTraceSerializer } from "@opentelemetry/otlp-transformer";
import { BatchLogRecordProcessor } from "@opentelemetry/sdk-logs";
import type { LogRecordExporter, LogRecordProcessor } from "@opentelemetry/sdk-logs";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace";
import type { SpanExporter, SpanProcessor } from "@opentelemetry/sdk-trace";
import { Array as Arr, Option, pipe } from "effect";

/** @hime5 plover.browser-export.keepalive-budget-bytes */
const KEEPALIVE_BUDGET_BYTES = 61_440;

/** @hime5 plover.browser-export.max-items */
const MAX_ITEMS = 256;

/** @hime5 plover.browser-export.half */
const HALF = 2;

/** @hime5 plover.browser-export.chunk-bytes */
const CHUNK_BYTES = KEEPALIVE_BUDGET_BYTES / HALF;

/** @hime5 plover.browser-export.single */
const SINGLE = 1;

/** @hime5 plover.browser-export.no-bytes */
const NO_BYTES = 0;

/** @hime5 plover.browser-export.succeeded */
const SUCCEEDED: ExportResult = { code: ExportResultCode.SUCCESS };

/** @internal */
export type Bytes<Item> = (items: readonly Item[]) => number;

/** @hime5 plover.browser-export.done */
type Done = (result: ExportResult) => void;

/** @hime5 plover.browser-export.start */
type Start = (done: Done) => void;

const isTooBig = <Item>(items: readonly Item[], bytes: Bytes<Item>): boolean =>
  items.length > MAX_ITEMS || bytes(items) > CHUNK_BYTES;

/** @internal */
export const chunksOf = <Item>(
  items: readonly Item[],
  bytes: Bytes<Item>,
): readonly (readonly Item[])[] => {
  if (items.length <= SINGLE || !isTooBig(items, bytes)) {
    return [items];
  }
  const [left, right] = Arr.splitAt(items, Math.ceil(items.length / HALF));
  return [...chunksOf(left, bytes), ...chunksOf(right, bytes)];
};

const sentInOrder =
  (starts: readonly Start[]): Start =>
  (done): void => {
    Arr.match(starts, {
      onEmpty: () => {
        done(SUCCEEDED);
      },
      onNonEmpty: ([first, ...rest]) => {
        first((result) => {
          if (result.code === ExportResultCode.SUCCESS) {
            sentInOrder(rest)(done);
          } else {
            done(result);
          }
        });
      },
    });
  };

const byteLengthOf = (encoded: Uint8Array | undefined): number =>
  pipe(
    Option.fromNullishOr(encoded),
    Option.map(({ byteLength }) => byteLength),
    Option.getOrElse(() => NO_BYTES),
  );

type Send<Item> = (items: readonly Item[], done: Done) => void;

type Serialize<Item> = (items: readonly Item[]) => Uint8Array | undefined;

const splitExport =
  <Item>(send: Send<Item>, serialize: Serialize<Item>) =>
  (items: readonly Item[], done: Done): void => {
    const chunks = chunksOf(items, (chunk) => byteLengthOf(serialize(chunk)));
    sentInOrder(
      pipe(
        chunks,
        Arr.map((chunk): Start => (finish): void => {
          send(chunk, finish);
        }),
      ),
    )(done);
  };

const splitLogs = (inner: OTLPLogExporter): LogRecordExporter => ({
  export: splitExport(
    (records, done) => {
      inner.export([...records], done);
    },
    (records) => JsonLogsSerializer.serializeRequest([...records]),
  ),
  shutdown: () => inner.shutdown(),
  forceFlush: () => inner.forceFlush(),
});

const splitSpans = (inner: OTLPTraceExporter): SpanExporter => ({
  export: splitExport(
    (spans, done) => {
      inner.export([...spans], done);
    },
    (spans) => JsonTraceSerializer.serializeRequest([...spans]),
  ),
  shutdown: () => inner.shutdown(),
  forceFlush: () => inner.forceFlush(),
});

/** @internal */
export const logProcessor = (url: string): LogRecordProcessor =>
  new BatchLogRecordProcessor({ exporter: splitLogs(new OTLPLogExporter({ url })) });

/** @internal */
export const spanProcessor = (url: string): SpanProcessor =>
  new BatchSpanProcessor({ exporter: splitSpans(new OTLPTraceExporter({ url })) });
