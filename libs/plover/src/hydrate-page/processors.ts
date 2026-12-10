import {
  createDocumentLogRecordProcessor,
  createDocumentSpanProcessor,
  createLocationDocumentProvider,
} from "@opentelemetry/browser-sdk/document";
import type { LogRecordProcessor } from "@opentelemetry/sdk-logs";
import type { SpanProcessor } from "@opentelemetry/sdk-trace";

import { logProcessor, spanProcessor } from "./browser-export.ts";
import { environmentLogs, environmentSpans } from "./environment.ts";

/**
 * @hime5 plover.processors.processors
 * @internal
 */
export interface Processors {
  readonly spans: readonly SpanProcessor[];
  readonly logs: readonly LogRecordProcessor[];
}

/** @internal */
export const processorsOf = (traces: string, logs: string): Processors => {
  const document = createLocationDocumentProvider();
  return {
    spans: [createDocumentSpanProcessor(document), environmentSpans, spanProcessor(traces)],
    logs: [createDocumentLogRecordProcessor(document), environmentLogs, logProcessor(logs)],
  };
};
