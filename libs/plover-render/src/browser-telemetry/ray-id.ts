import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { Attributes } from "./log-record.ts";

/** @hime5 plover.ray-id.attribute */
const RAY_ID = "cloudflare.ray_id";

/** @hime5 plover.ray-id.header */
const RAY_HEADER = "cf-ray";

/** @hime5 plover.ray-id.server-timing-name */
const SERVER_TIMING_NAME = "cfRay";

/** @hime5 plover.ray-id.colo-separator */
const COLO_SEPARATOR = "-";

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
    Option.flatMap(({ description }) => rayOfHeader(description)),
  );

const rayAttribute = (ray: Option.Option<string>): Attributes => ({
  [RAY_ID]: Option.getOrUndefined(ray),
});

/** @internal */
export const rayOfResponse = ({ headers }: Response): Attributes =>
  rayAttribute(rayOfHeader(headers.get(RAY_HEADER)));

/** @internal */
export const rayOfEntry = (entry: TimedEntry): Attributes => rayAttribute(rayOfTimings([entry]));
