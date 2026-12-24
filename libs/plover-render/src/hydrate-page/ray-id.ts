import type { FetchCustomAttributeFunction } from "@opentelemetry/browser-instrumentation/experimental/fetch";
import type { LogRecordProcessor } from "@opentelemetry/sdk-logs";
import { Array as Arr, Option, Predicate, String as Str, pipe } from "effect";

/**
 * @hime5 plover.ray-id.attribute
 * @internal
 */
export const RAY_ID = "cloudflare.ray_id";

/** @hime5 plover.ray-id.header */
const RAY_HEADER = "cf-ray";

/** @hime5 plover.ray-id.server-timing-name */
const SERVER_TIMING_NAME = "cfRay";

/** @hime5 plover.ray-id.colo-separator */
const COLO_SEPARATOR = "-";

/** @hime5 plover.ray-id.url */
const URL_FULL = "url.full";

/** @hime5 plover.ray-id.timed-events */
const TIMED_EVENTS = ["browser.navigation_timing", "browser.resource_timing"];

/** @hime5 plover.ray-id.server-timing */
type ServerTiming = Readonly<{ name: string; description: string }>;

/** @hime5 plover.ray-id.timed-entry */
type TimedEntry = Readonly<{ serverTiming: readonly ServerTiming[] }>;

/** @internal */
export const rayOfHeader = (value: string | null): Option.Option<string> =>
  pipe(
    Option.fromNullishOr(value),
    Option.flatMap((header) => Arr.head(Str.split(header, COLO_SEPARATOR))),
    Option.map(Str.trim),
    Option.filter(Str.isNonEmpty),
  );

/** @internal */
export const rayOfTimings = (entries: readonly TimedEntry[]): Option.Option<string> =>
  pipe(
    entries,
    Arr.flatMap(({ serverTiming }) => serverTiming),
    Arr.findLast(({ name }) => name === SERVER_TIMING_NAME),
    Option.map(({ description }) => description),
    Option.filter(Str.isNonEmpty),
  );

const isTimed = (entry: PerformanceEntry): entry is PerformanceResourceTiming =>
  "serverTiming" in entry;

const rayOfUrl = (url: unknown): Option.Option<string> =>
  pipe(
    Option.liftPredicate(url, Predicate.isString),
    Option.flatMap((name) =>
      rayOfTimings(pipe(performance.getEntriesByName(name), Arr.filter(isTimed))),
    ),
  );

/**
 * @hime5 plover.ray-id.fetch-ray
 * @internal
 */
export const fetchRay: FetchCustomAttributeFunction = (span, _request, result) => {
  if (result instanceof Response) {
    Option.map(rayOfHeader(result.headers.get(RAY_HEADER)), (ray) =>
      span.setAttribute(RAY_ID, ray),
    );
  }
};

const settled = (): Promise<void> => Promise.resolve();

/**
 * @hime5 plover.ray-id.ray-logs
 * @internal
 */
export const rayLogs: LogRecordProcessor = {
  onEmit: (record): void => {
    if (Arr.contains(TIMED_EVENTS, record.eventName)) {
      Option.map(rayOfUrl(record.attributes[URL_FULL]), (ray) => record.setAttribute(RAY_ID, ray));
    }
  },
  forceFlush: settled,
  shutdown: settled,
};
