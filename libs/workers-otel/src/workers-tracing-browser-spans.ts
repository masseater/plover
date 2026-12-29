import { receiver } from "#/receive-browser/index.ts";
import type { BrowserOptions } from "#/receive-browser/index.ts";
import { TraceRequest, logTraceRequest, spanCount, traceRequestOf } from "#/span/index.ts";

export const browserSpans: (options: BrowserOptions) => (request: Request) => Promise<Response> =
  receiver({
    name: "spans",
    payload: TraceRequest,
    of: traceRequestOf,
    count: spanCount,
    record: logTraceRequest,
  });
