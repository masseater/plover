import {
  createDocumentLogRecordProcessor,
  createDocumentSpanProcessor,
  createLocationDocumentProvider,
} from "@opentelemetry/browser-sdk/document";
import type { LogRecordProcessor } from "@opentelemetry/sdk-logs";
import type { SpanProcessor } from "@opentelemetry/sdk-trace";
import { Effect } from "effect";

import { logProcessor, spanProcessor } from "./browser-export.ts";
import { environmentLogs, environmentSpans } from "./environment.ts";
import { filteredLogs, filteredSpans, pageOf } from "./filtered.ts";
import type { Page } from "./filtered.ts";
import { rayLogs } from "./ray-id.ts";

/**
 * @hime5 plover.processors.processors
 * @internal
 */
export interface Processors {
  readonly spans: readonly SpanProcessor[];
  readonly logs: readonly LogRecordProcessor[];
}

const processorsWith = (traces: string, logs: string, page: Page): Processors => {
  const document = createLocationDocumentProvider();
  return {
    spans: [
      createDocumentSpanProcessor(document),
      environmentSpans,
      filteredSpans(page, spanProcessor(traces)),
    ],
    logs: [
      createDocumentLogRecordProcessor(document),
      environmentLogs,
      rayLogs,
      filteredLogs(page, logProcessor(logs)),
    ],
  };
};

/** @internal */
export const processorsOf = (
  traces: string,
  logs: string,
  sampleRate: number,
): Effect.Effect<Processors> =>
  pageOf(sampleRate).pipe(Effect.map((page) => processorsWith(traces, logs, page)));
