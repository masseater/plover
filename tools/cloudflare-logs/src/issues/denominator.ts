import { Array as Arr, Effect, Option, Record as Rec, pipe } from "effect";

import type { TimeRange } from "#/window/index.ts";

import { matches, stringAt } from "./event.ts";
import { BRANCHES, KEYS } from "./keys.ts";
import { scriptOf } from "./occurrences.ts";
import type { ReadEvent } from "./occurrences.ts";
import type { ReadAll } from "./read-all.ts";
import { scriptSettings } from "./script-settings.ts";

/** @hime5 cloudflare-logs.issues.denominator.concurrency */
const CONCURRENCY = 4;

/** @hime5 cloudflare-logs.issues.denominator.full-rate */
const FULL_RATE = 1;

/** @hime5 cloudflare-logs.issues.denominator.archive-note */
const ARCHIVE_NOTE = "not counted: the archive keeps only 1% of the events whose Outcome is ok";

/** @hime5 cloudflare-logs.issues.denominator.unknown-origin */
const UNKNOWN_ORIGIN = "(none)";

/** @hime5 cloudflare-logs.issues.denominator.worker-count */
export interface WorkerCount {
  readonly scriptName: string;
  readonly headSamplingRate: Option.Option<number>;
  readonly sampled: boolean;
  readonly exceptionsByOrigin: Readonly<Record<string, number>>;
  readonly failedWideEvents: number;
}

/** @hime5 cloudflare-logs.issues.denominator.denominator */
export interface Denominator {
  readonly counted: TimeRange;
  readonly uncounted: Option.Option<{ readonly range: TimeRange; readonly note: string }>;
  readonly read: number;
  readonly complete: boolean;
  readonly unmatchedSuppressed: number;
  readonly truncated: number;
  readonly workers: readonly WorkerCount[];
}

const countBy = <Item>(
  items: readonly Item[],
  keyOf: (item: Item) => string,
): Readonly<Record<string, number>> =>
  pipe(
    items,
    Arr.groupBy(keyOf),
    Rec.map((group: readonly Item[]) => Arr.length(group)),
  );

const rateOf = Effect.fn("cloudflare-logs.issues.head-sampling-rate")(function* rateOf(
  accountId: string,
  scriptName: string,
) {
  const settings = yield* scriptSettings(accountId, scriptName);
  return pipe(
    settings,
    Option.flatMap((found) => Option.fromNullishOr(found.observability)),
    Option.flatMap((observability) =>
      pipe(
        Option.fromNullishOr(observability.logs),
        Option.flatMap((logs) => Option.fromNullishOr(logs.headSamplingRate)),
        Option.orElse(() => Option.fromNullishOr(observability.headSamplingRate)),
        Option.orElseSome(() => FULL_RATE),
      ),
    ),
  );
});

/** @hime5 cloudflare-logs.issues.denominator.denominator-input */
export interface DenominatorInput {
  readonly accountId: string;
  readonly counted: TimeRange;
  readonly requested: TimeRange;
  readonly failures: ReadAll;
  readonly exceptions: ReadAll;
  readonly unmatchedSuppressed: number;
}

const workerCount = (
  input: DenominatorInput,
  scriptName: string,
  rate: Option.Option<number>,
): WorkerCount => ({
  scriptName,
  headSamplingRate: rate,
  sampled: Option.exists(rate, (found) => found < FULL_RATE),
  exceptionsByOrigin: countBy(
    pipe(
      input.exceptions.events,
      Arr.filter((event: ReadEvent) => scriptOf(event) === scriptName),
    ),
    (event) => Option.getOrElse(stringAt(event.flat, KEYS.origin), () => UNKNOWN_ORIGIN),
  ),
  failedWideEvents: pipe(
    input.failures.events,
    Arr.filter(
      (event: ReadEvent) => scriptOf(event) === scriptName && matches(BRANCHES.wide, event.flat),
    ),
    Arr.length,
  ),
});

const countFor =
  (input: DenominatorInput) =>
  (
    scriptName: string,
  ): Effect.Effect<WorkerCount, never, Effect.Services<ReturnType<typeof rateOf>>> =>
    Effect.map(rateOf(input.accountId, scriptName), (rate) => workerCount(input, scriptName, rate));

const uncountedOf = (counted: TimeRange, requested: TimeRange): Denominator["uncounted"] =>
  pipe(
    Option.liftPredicate(requested, ({ from }) => from < counted.from),
    Option.map(({ from }) => ({ range: { from, to: counted.from }, note: ARCHIVE_NOTE })),
  );

/** @internal */
export const denominatorOf = Effect.fn("cloudflare-logs.issues.denominator")(
  function* denominatorOf(input: DenominatorInput) {
    const scripts = pipe(
      Arr.appendAll(input.failures.events, input.exceptions.events),
      Arr.map(scriptOf),
      Arr.dedupe,
    );
    const workers = yield* pipe(
      scripts,
      Effect.forEach(countFor(input), { concurrency: CONCURRENCY }),
    );
    return {
      counted: input.counted,
      uncounted: uncountedOf(input.counted, input.requested),
      read: Arr.length(input.failures.events),
      complete: input.failures.complete && input.exceptions.complete,
      unmatchedSuppressed: input.unmatchedSuppressed,
      truncated: pipe(
        input.failures.events,
        Arr.filter((event: ReadEvent) =>
          Option.exists(Rec.get(event.flat, KEYS.truncated), (value) => value === true),
        ),
        Arr.length,
      ),
      workers,
    } satisfies Denominator;
  },
);
