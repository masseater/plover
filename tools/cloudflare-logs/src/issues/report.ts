import type { contextOf } from "@r_masseater/plover/sourcemaps";
import { Array as Arr, Effect, Option, Record as Rec, Result, pipe } from "effect";

import type { TimeRange } from "#/window/index.ts";

import { analyse, readPrograms } from "./analyse.ts";
import type { Analysed } from "./analyse.ts";
import { denominatorOf } from "./denominator.ts";
import type { Denominator } from "./denominator.ts";
import { groupAll, issueIdOf } from "./group.ts";
import type { Issue, Probe } from "./group.ts";
import { exceptionFilters, issuesFilters } from "./keys.ts";
import { occurrencesOf, suppressedOf } from "./occurrences.ts";
import type { Occurrence } from "./occurrences.ts";
import { readAll } from "./read-all.ts";
import { readSources, traceMapsOf, traceOccurrence } from "./trace.ts";
import type { Sources, Traced } from "./trace.ts";

type Frame = Parameters<typeof contextOf>[1];

/** @hime5 cloudflare-logs.issues.report.probe-issue */
const PROBE_ISSUE = "probe";

/** @hime5 cloudflare-logs.issues.report.issues-options */
export interface IssuesOptions {
  readonly accountId: string;
  readonly service: string;
  readonly needle: string;
  readonly counted: TimeRange;
  readonly requested: TimeRange;
}

/** @hime5 cloudflare-logs.issues.report.event-failure */
export interface EventFailure {
  readonly occurrence: string;
  readonly issue: string;
  readonly frames: readonly unknown[];
}

/** @hime5 cloudflare-logs.issues.report.issues-report */
export interface IssuesReport {
  readonly issues: readonly Issue[];
  readonly probes: readonly Probe[];
  readonly denominator: Denominator;
  readonly byEvent: Readonly<Record<string, readonly EventFailure[]>>;
}

type FrameJson = Pick<Frame, "file" | "line" | "column" | "name">;

const frameJson = (frame: Frame): FrameJson => ({
  file: frame.file,
  line: frame.line,
  column: frame.column,
  name: frame.name,
});

const tracedJson = (traced: Traced): FrameJson | (FrameJson & Readonly<{ unresolved: string }>) =>
  Result.match(traced.original, {
    onSuccess: frameJson,
    onFailure: (reason) => ({ ...frameJson(traced.generated), unresolved: reason }),
  });

const eventFailureOf = (analysed: Analysed): readonly [string, EventFailure] => [
  analysed.occurrence.eventId,
  {
    occurrence: analysed.occurrence.id,
    issue: pipe(
      Option.liftPredicate(analysed.key, () => !analysed.probe),
      Option.match({ onNone: () => PROBE_ISSUE, onSome: issueIdOf }),
    ),
    frames: pipe(analysed.traced, Arr.map(tracedJson)),
  },
];

/** @internal */
export const byEventOf = (analysed: readonly Analysed[]): IssuesReport["byEvent"] =>
  pipe(
    analysed,
    Arr.map(eventFailureOf),
    Arr.groupBy(([eventId]: readonly [string, EventFailure]) => eventId),
    Rec.map((entries: readonly (readonly [string, EventFailure])[]) =>
      pipe(
        entries,
        Arr.map(([, failure]: readonly [string, EventFailure]) => failure),
      ),
    ),
  );

/** @internal */
export const analysedWith = Effect.fn(function* analysedWith(
  sources: Sources,
  occurrences: readonly Occurrence[],
) {
  const maps = traceMapsOf(sources);
  const traced = pipe(
    occurrences,
    Arr.map((occurrence: Occurrence) => traceOccurrence(sources, maps, occurrence)),
  );
  const programs = yield* readPrograms(maps, traced);
  return {
    maps,
    analysed: Arr.zipWith(occurrences, traced, (occurrence, frames) =>
      analyse(programs, occurrence, frames),
    ),
  };
});

/** @internal */
export const readIssues = Effect.fn(function* readIssues(options: IssuesOptions) {
  const read = {
    accountId: options.accountId,
    timeframe: options.counted,
    needle: options.needle,
  };
  const failures = yield* readAll({
    ...read,
    queryId: "worker-logs-issues",
    filters: issuesFilters(options.service),
  });
  const exceptions = yield* readAll({
    ...read,
    queryId: "worker-logs-exceptions",
    filters: exceptionFilters(options.service),
  });
  const occurrences = pipe(failures.events, Arr.flatMap(occurrencesOf));
  const suppressed = pipe(failures.events, Arr.map(suppressedOf), Arr.getSomes);
  const sources = yield* readSources(options.accountId, occurrences);
  const { maps, analysed } = yield* analysedWith(sources, occurrences);
  const grouped = groupAll(maps, analysed, suppressed);
  const denominator = yield* denominatorOf({
    accountId: options.accountId,
    counted: options.counted,
    requested: options.requested,
    failures,
    exceptions,
    unmatchedSuppressed: grouped.unmatchedSuppressed,
  });
  return {
    issues: grouped.issues,
    probes: grouped.probes,
    denominator,
    byEvent: byEventOf(analysed),
  } satisfies IssuesReport;
});
