import { fieldsOf, named } from "#/browser-telemetry/instruments/performance-entries.ts";
import { rayOfEntry } from "#/browser-telemetry/instruments/ray-id.ts";
import type { Attributes } from "#/browser-telemetry/log-record.ts";

import { FETCHED_FIELDS, RESOURCE_PREFIX } from "./resource-timing.ts";

/** @hime5 plover.navigation-timing.navigation-fields */
const NAVIGATION_FIELDS = [
  "type",
  "domComplete",
  "domContentLoadedEventEnd",
  "domContentLoadedEventStart",
  "domInteractive",
  "loadEventEnd",
  "loadEventStart",
  "redirectCount",
  "unloadEventEnd",
  "unloadEventStart",
];

/** @internal */
export const navigationAttributes = (
  entry: PerformanceNavigationTiming,
): Attributes & Readonly<Record<"url.full", string>> => {
  const fields = fieldsOf(entry);
  return {
    "url.full": entry.name,
    ...named("browser.navigation_timing.", fields, NAVIGATION_FIELDS),
    ...named(RESOURCE_PREFIX, fields, FETCHED_FIELDS),
    ...rayOfEntry(entry),
  };
};
