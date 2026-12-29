import { Array as Arr, pipe } from "effect";

/** @hime5 cloudflare-logs.trace-timeline.queries.limit */
const LIMIT = 2000;

/** @internal */
export const isCut = (rows: readonly unknown[]): boolean => rows.length >= LIMIT;

const anyOf = (field: string, ids: readonly string[]): string =>
  pipe(
    ids,
    Arr.map((id) => `${field} = '${id}'`),
    Arr.join(" OR "),
  );

/** @internal */
export const logsOfTrace = (traceIds: readonly string[]): string =>
  `SELECT message, rayId, attributes FROM logs.workersLogs WHERE ${anyOf("attributes['annotations.traceId']", traceIds)} ORDER BY timestamp LIMIT ${String(LIMIT)}`;

/** @internal */
export const wideEventsOfRay = (ray: string): string =>
  `SELECT message, rayId, attributes FROM logs.workersLogs WHERE rayId = '${ray}' AND message = 'wide_event' ORDER BY timestamp LIMIT ${String(LIMIT)}`;

/** @internal */
export const spansOfTraces = (traceIds: readonly string[]): string =>
  `SELECT spanName, serviceName, startTime, durationMs, url, attributes FROM logs.traces WHERE ${anyOf("attributes['traceId']", traceIds)} ORDER BY startTime LIMIT ${String(LIMIT)}`;

/** @internal */
export const spansOfRays = (rays: readonly string[]): string =>
  `SELECT spanName, serviceName, startTime, durationMs, url, attributes FROM logs.traces WHERE ${anyOf("attributes['cloudflare.ray_id']", rays)} ORDER BY startTime LIMIT ${String(LIMIT)}`;
