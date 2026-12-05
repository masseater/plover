import { ExportResultCode } from "@opentelemetry/core";
import type { ExportResult } from "@opentelemetry/core";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { JsonLogsSerializer, JsonTraceSerializer } from "@opentelemetry/otlp-transformer";
import { BatchLogRecordProcessor } from "@opentelemetry/sdk-logs";
import type { LogRecordExporter, LogRecordProcessor } from "@opentelemetry/sdk-logs";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace";
import type { SpanExporter, SpanProcessor } from "@opentelemetry/sdk-trace";
import { Array as Arr, Effect, Exit, Option, pipe } from "effect";

const KEEPALIVE_BUDGET_BYTES = 61_440;

const MAX_ITEMS = 256;

const HALF = 2;

const CHUNK_BYTES = KEEPALIVE_BUDGET_BYTES / HALF;

const SINGLE = 1;

const NO_BYTES = 0;

const SUCCEEDED: ExportResult = { code: ExportResultCode.SUCCESS };

const FAILED: ExportResult = { code: ExportResultCode.FAILED };

/** @internal */
export type Bytes<Item> = (items: readonly Item[]) => number;

type Done = (result: ExportResult) => void;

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

const sent = (start: Start): Effect.Effect<ExportResult> =>
  Effect.callback<ExportResult>((resume) => {
    start((result) => {
      resume(Effect.succeed(result));
    });
  });

const isFailed = ({ code }: ExportResult): boolean => code !== ExportResultCode.SUCCESS;

const combined = (results: readonly ExportResult[]): ExportResult =>
  pipe(
    Arr.findFirst(results, isFailed),
    Option.getOrElse(() => SUCCEEDED),
  );

const resultOf = (exit: Exit.Exit<ExportResult>): ExportResult =>
  Exit.match(exit, { onSuccess: (result) => result, onFailure: () => FAILED });

const sendEach =
  <Item>(send: (chunk: readonly Item[]) => Start) =>
  (chunk: readonly Item[]): Effect.Effect<ExportResult> =>
    sent(send(chunk));

const exportInChunks =
  <Item>(chunks: readonly (readonly Item[])[], send: (chunk: readonly Item[]) => Start): Start =>
  (done): void => {
    const all = Effect.forEach(chunks, sendEach(send), { concurrency: 1 }).pipe(
      Effect.map(combined),
    );
    Effect.runCallback(all, {
      onExit: (exit) => {
        done(resultOf(exit));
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
    exportInChunks(chunks, (chunk): Start => (finish): void => {
      send(chunk, finish);
    })(done);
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
