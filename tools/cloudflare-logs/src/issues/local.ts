import { Array as Arr, Effect, pipe } from "effect";

import { matches } from "./event.ts";
import { groupAll } from "./group.ts";
import { issuesFilters } from "./keys.ts";
import { occurrencesOf, suppressedOf } from "./occurrences.ts";
import { readEventOf } from "./read-all.ts";
import type { RawEvent } from "./read-all.ts";
import { analysedWith, byEventOf } from "./report.ts";
import { localSources } from "./trace.ts";
import type { LocalWorker } from "./trace.ts";

/** @internal */
export const localIssues = Effect.fn(function* localIssues(
  worker: LocalWorker,
  service: string,
  events: readonly RawEvent[],
) {
  const filters = issuesFilters(service);
  const failures = pipe(
    events,
    Arr.map(readEventOf),
    Arr.filter((event) =>
      pipe(
        filters,
        Arr.every((filter) => matches(filter, event.flat)),
      ),
    ),
  );
  const occurrences = pipe(failures, Arr.flatMap(occurrencesOf));
  const suppressed = pipe(failures, Arr.map(suppressedOf), Arr.getSomes);
  const { maps, analysed } = yield* analysedWith(localSources(worker), occurrences);
  const grouped = groupAll(maps, analysed, suppressed);
  return {
    issues: grouped.issues,
    probes: grouped.probes,
    unmatchedSuppressed: grouped.unmatchedSuppressed,
    byEvent: byEventOf(analysed),
  };
});
