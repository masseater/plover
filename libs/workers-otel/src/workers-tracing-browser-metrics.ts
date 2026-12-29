import { MetricsRequest, logMetricsRequest, metricsRequestOf, pointCount } from "#/metric/index.ts";
import { receiver } from "#/receive-browser/index.ts";
import type { BrowserOptions } from "#/receive-browser/index.ts";

export const browserMetrics: (options: BrowserOptions) => (request: Request) => Promise<Response> =
  receiver({
    name: "metrics",
    payload: MetricsRequest,
    of: metricsRequestOf,
    count: pointCount,
    record: logMetricsRequest,
  });
