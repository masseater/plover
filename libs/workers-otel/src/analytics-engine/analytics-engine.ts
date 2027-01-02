import { finiteOrZero } from "@r_masseater/quinvaro";

/** @hime5 workers-otel.analytics-engine.max-index-bytes */
const MAX_INDEX_BYTES = 96;

/** @hime5 workers-otel.analytics-engine.start-index */
const START_INDEX = 0;

/** @hime5 workers-otel.analytics-engine.lowest-allowed */
const LOWEST_ALLOWED = 0;

/** @hime5 workers-otel.analytics-engine.encoder */
const encoder = new TextEncoder();

/** @hime5 workers-otel.analytics-engine.request-metric-input */
export interface RequestMetricInput {
  readonly route: string;
  readonly status: number;
  readonly durationMs: number;
  readonly cacheStatus: string;
  readonly botCategory: string;
  readonly service: string;
}

/** @hime5 workers-otel.analytics-engine.analytics-engine-data-point */
export interface AnalyticsEngineDataPoint {
  readonly blobs: readonly string[];
  readonly doubles: readonly number[];
  readonly indexes: readonly string[];
}

/** @hime5 workers-otel.analytics-engine.analytics-engine-dataset-like */
export interface AnalyticsEngineDatasetLike {
  readonly writeDataPoint: (point: AnalyticsEngineDataPoint) => void;
}

const truncateUtf8 = (value: string, maxBytes: number): string => {
  const encoded = encoder.encode(value);
  if (encoded.byteLength <= maxBytes) {
    return value;
  }
  return new TextDecoder().decode(encoded.subarray(START_INDEX, maxBytes), { stream: true });
};

export const toAnalyticsDataPoint = ({
  route,
  status,
  durationMs,
  cacheStatus,
  botCategory,
  service,
}: RequestMetricInput): AnalyticsEngineDataPoint => ({
  blobs: [service, route, cacheStatus, botCategory],
  doubles: [finiteOrZero(status), Math.max(LOWEST_ALLOWED, finiteOrZero(durationMs))],
  indexes: [truncateUtf8(service, MAX_INDEX_BYTES)],
});

export const writeRequestMetric = (
  dataset: AnalyticsEngineDatasetLike,
  metric: RequestMetricInput,
): AnalyticsEngineDataPoint => {
  const point = toAnalyticsDataPoint(metric);
  dataset.writeDataPoint(point);
  return point;
};
