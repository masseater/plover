import { Array as Arr, Console, Effect, Option, Record as Rec, pipe } from "effect";

import { present, printJson } from "#/print-json/index.ts";
import type { Json } from "#/print-json/index.ts";

import type { Denominator, WorkerCount } from "./denominator.ts";
import type { Issue, Probe } from "./group.ts";
import type { IssuesReport } from "./report.ts";

const issueJson = (issue: Issue): Json => ({
  id: issue.id,
  scriptName: issue.scriptName,
  type: issue.type,
  ...present(
    "place",
    issue.place.pipe(
      Option.map((place) => ({
        file: place.file,
        line: place.line,
        ...present("unresolved", place.unresolved),
      })),
    ),
  ),
  count: issue.count,
  occurrences: issue.occurrences,
  suppressed: issue.suppressed,
  messages: issue.messages,
  first: issue.first,
  last: issue.last,
});

const workerJson = (worker: WorkerCount): Json => ({
  scriptName: worker.scriptName,
  ...present("headSamplingRate", worker.headSamplingRate),
  sampled: worker.sampled,
  exceptionsByOrigin: worker.exceptionsByOrigin,
  failedWideEvents: worker.failedWideEvents,
});

const denominatorJson = (denominator: Denominator): Json => ({
  counted: denominator.counted,
  ...present("uncounted", denominator.uncounted),
  read: denominator.read,
  complete: denominator.complete,
  unmatchedSuppressed: denominator.unmatchedSuppressed,
  truncated: denominator.truncated,
  workers: pipe(denominator.workers, Arr.map(workerJson)),
});

const probeJson = (probe: Probe): Json => ({ ...probe });

/** @internal */
export const printIssues = Effect.fn(function* printIssues(report: IssuesReport) {
  yield* Console.log("issues");
  yield* Effect.forEach(
    report.issues,
    (issue) => printJson(issueJson(issue), present("context", issue.context)),
    { concurrency: 1, discard: true },
  );
  yield* Console.log("denominator");
  yield* printJson(denominatorJson(report.denominator));
  yield* Console.log("probes");
  yield* Effect.forEach(report.probes, (probe) => printJson(probeJson(probe)), {
    concurrency: 1,
    discard: true,
  });
});

/** @internal */
export const withFailures =
  (report: IssuesReport) =>
  <Event extends { readonly id?: string }>(
    event: Event,
  ): Event | (Event & { readonly failures: unknown }) =>
    pipe(
      Option.fromUndefinedOr(event.id),
      Option.flatMap((id) => Rec.get(report.byEvent, id)),
      Option.match({ onNone: () => event, onSome: (failures) => ({ ...event, failures }) }),
    );
