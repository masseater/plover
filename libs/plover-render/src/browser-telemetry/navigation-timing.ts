import type { Attributes } from "./log-record.ts";
import { fieldsOf, named } from "./performance-entries.ts";
import { rayOfEntry } from "./ray-id.ts";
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
export const navigationAttributes = (entry: PerformanceNavigationTiming): Attributes => {
  const fields = fieldsOf(entry);
  return {
    "url.full": entry.name,
    ...named("browser.navigation_timing.", fields, NAVIGATION_FIELDS),
    ...named(RESOURCE_PREFIX, fields, FETCHED_FIELDS),
    ...rayOfEntry(entry),
  };
};
