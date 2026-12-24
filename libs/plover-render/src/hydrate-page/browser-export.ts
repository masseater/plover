import { ExportResultCode } from "@opentelemetry/core";
import type { ExportResult } from "@opentelemetry/core";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { JsonLogsSerializer, JsonTraceSerializer } from "@opentelemetry/otlp-transformer";
import { BatchLogRecordProcessor } from "@opentelemetry/sdk-logs";
import type { LogRecordExporter, LogRecordProcessor } from "@opentelemetry/sdk-logs";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace";
import type { SpanExporter, SpanProcessor } from "@opentelemetry/sdk-trace";
import { Array as Arr, Function, Option, pipe } from "effect";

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

const byteLengthOf = (encoded: Uint8Array | undefined): number =>
  pipe(
    Option.fromNullishOr(encoded),
    Option.map(({ byteLength }) => byteLength),
    Option.getOrElse(() => NO_BYTES),
  );

type Send<Item> = (items: readonly Item[]) => void;

type Serialize<Item> = (items: readonly Item[]) => Uint8Array | undefined;

const handedOver =
  <Item>(send: Send<Item>, serialize: Serialize<Item>) =>
  (items: readonly Item[], done: Done): void => {
    const chunks = chunksOf(items, (chunk) => byteLengthOf(serialize(chunk)));
    for (const chunk of chunks) {
      send(chunk);
    }
    done(SUCCEEDED);
  };

/** @internal */
export const handedOverLogs = (inner: LogRecordExporter): LogRecordExporter => ({
  export: handedOver(
    (records) => {
      inner.export([...records], Function.constVoid);
    },
    (records) => JsonLogsSerializer.serializeRequest([...records]),
  ),
  shutdown: () => inner.shutdown(),
  forceFlush: () => Promise.resolve(),
});

const handedOverSpans = (inner: SpanExporter): SpanExporter => ({
  export: handedOver(
    (spans) => {
      inner.export([...spans], Function.constVoid);
    },
    (spans) => JsonTraceSerializer.serializeRequest([...spans]),
  ),
  shutdown: () => inner.shutdown(),
  forceFlush: () => Promise.resolve(),
});

/** @internal */
export const logProcessor = (url: string): LogRecordProcessor =>
  new BatchLogRecordProcessor({ exporter: handedOverLogs(new OTLPLogExporter({ url })) });

/** @internal */
export const spanProcessor = (url: string): SpanProcessor =>
  new BatchSpanProcessor({ exporter: handedOverSpans(new OTLPTraceExporter({ url })) });
