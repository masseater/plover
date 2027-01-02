import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Array as Arr, DateTime, Option, String as Str } from "effect";
import { array, boolean, constantFrom, integer, oneof, record } from "fast-check";

import { archiveDatePrefixes, splitTimeWindow } from "./window.ts";

/** @hime5 cloudflare-logs.window.test.runs */
const RUNS = 100;

/** @hime5 cloudflare-logs.window.test.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 cloudflare-logs.window.test.place-step */
const PLACE_STEP = 1;

/** @hime5 cloudflare-logs.window.test.digit-pair */
const DIGIT_PAIR = 2;

/** @hime5 cloudflare-logs.window.test.start-index */
const START_INDEX = 0;

/** @hime5 cloudflare-logs.window.test.no-entries */
const NO_ENTRIES = 0;

/** @hime5 cloudflare-logs.window.test.no-amount */
const NO_AMOUNT = 0;

/** @hime5 cloudflare-logs.window.test.both-sides */
const BOTH_SIDES = 2;

/** @hime5 cloudflare-logs.window.test.lowest-allowed */
const LOWEST_ALLOWED = 0;

/** @hime5 cloudflare-logs.window.test.latest-days */
const LATEST_DAYS = 5;

/** @hime5 cloudflare-logs.window.test.days-kept */
const DAYS_KEPT = 7;

/** @hime5 cloudflare-logs.window.test.fourteen */
const FOURTEEN = 14;

/** @hime5 cloudflare-logs.window.test.twenty-five */
const TWENTY_FIVE = 25;

/** @hime5 cloudflare-logs.window.test.day-ms */
const DAY_MS = 86_400_000;

/** @hime5 cloudflare-logs.window.test.default-retention-ms */
const DEFAULT_RETENTION_MS = DAYS_KEPT * DAY_MS;

/** @hime5 cloudflare-logs.window.test.min-epoch-ms */
const MIN_EPOCH_MS = 1_577_836_800_000;

/** @hime5 cloudflare-logs.window.test.max-epoch-ms */
const MAX_EPOCH_MS = 1_893_456_000_000;

/** @hime5 cloudflare-logs.window.test.max-prefix-count */
const MAX_PREFIX_COUNT = 6;

/** @hime5 cloudflare-logs.window.test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 cloudflare-logs.window.test.authority */
const AUTHORITY = "tools/cloudflare-logs/AGENTS.md and repository#2281";

/** @hime5 cloudflare-logs.window.test.raw-prefixes */
const RAW_PREFIXES: readonly string[] = [
  "failures",
  "sample",
  " failures/ ",
  "sample/",
  "",
  "   ",
  "/",
  " / ",
  "logs/prod/",
];

/** @hime5 cloudflare-logs.window.test.observed-range */
type ObservedRange =
  | { readonly present: false }
  | { readonly present: true; readonly from: number; readonly to: number };

/** @hime5 cloudflare-logs.window.test.split-plan */
interface SplitPlan {
  readonly from: number;
  readonly to: number;
  readonly now: number;
  readonly retentionMs?: number;
}

/** @hime5 cloudflare-logs.window.test.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

/** @hime5 cloudflare-logs.window.test.none-range */
const NONE_RANGE: ObservedRange = { present: false };

const observedAt = (observations: readonly Observation[], checkpoint: string): unknown => {
  for (const entry of observations) {
    if (entry.checkpoint === checkpoint) {
      return entry.value;
    }
  }
  return { missingCheckpoint: checkpoint };
};

const checkField = ({ observations, checkpoint, law, expected }: FieldCheck): Verdict =>
  differs(checkpoint, law, observedAt(observations, checkpoint), expected) ?? pass;

const combineVerdicts = (verdicts: readonly Verdict[]): Verdict => {
  for (const verdict of verdicts) {
    if (verdict.kind === "violation") {
      return verdict;
    }
  }
  return pass;
};

const toObservedRange = (
  range: Option.Option<{ readonly from: number; readonly to: number }>,
): ObservedRange =>
  Option.match(range, {
    onNone: () => NONE_RANGE,
    onSome: ({ from, to }) => ({ present: true, from, to }),
  });

const expectedTelemetry = (plan: SplitPlan, cutoff: number): ObservedRange => {
  const start = Math.max(plan.from, cutoff);
  const end = Math.min(plan.to, plan.now);
  if (start <= end) {
    return { present: true, from: start, to: end };
  }
  return NONE_RANGE;
};

const expectedArchive = (plan: SplitPlan, cutoff: number): ObservedRange => {
  if (plan.from < cutoff) {
    return { present: true, from: plan.from, to: Math.min(plan.to, cutoff - PLACE_STEP) };
  }
  return NONE_RANGE;
};

const expectedSplit = (
  plan: SplitPlan,
): { readonly telemetry: ObservedRange; readonly archive: ObservedRange } => {
  if (plan.from > plan.to) {
    return { telemetry: NONE_RANGE, archive: NONE_RANGE };
  }
  const retention = plan.retentionMs ?? DEFAULT_RETENTION_MS;
  const cutoff = plan.now - retention;
  return {
    telemetry: expectedTelemetry(plan, cutoff),
    archive: expectedArchive(plan, cutoff),
  };
};

const formatCompactUtcDay = (dayIndex: number): string => {
  const parts = DateTime.toPartsUtc(DateTime.makeUnsafe(dayIndex * DAY_MS));
  const year = String(parts.year);
  const month = Str.padStart(DIGIT_PAIR, "0")(String(parts.month));
  const day = Str.padStart(DIGIT_PAIR, "0")(String(parts.day));
  return `${year}${month}${day}`;
};

const stripTrailingSlash = (value: string): string => {
  if (Str.endsWith("/")(value)) {
    return Str.slice(START_INDEX, -PLACE_STEP)(value);
  }
  return value;
};

const cleanPrefixes = (rawPrefixes: readonly string[]): readonly string[] => {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of rawPrefixes) {
    const stripped = stripTrailingSlash(Str.trim(raw));
    if (stripped.length > NO_ENTRIES && !seen.has(stripped)) {
      seen.add(stripped);
      cleaned.push(stripped);
    }
  }
  return cleaned;
};

const listCompactDays = (from: number, to: number): readonly string[] => {
  const firstDay = Math.floor(from / DAY_MS);
  const lastDay = Math.floor(to / DAY_MS);
  const days: string[] = [];
  for (let day = firstDay; day <= lastDay; day += PLACE_STEP) {
    days.push(formatCompactUtcDay(day));
  }
  return days;
};

const expectedArchivePrefixes = (
  from: number,
  to: number,
  rawPrefixes: readonly string[],
): readonly string[] => {
  if (from > to) {
    return Arr.empty();
  }
  const days = listCompactDays(from, to);
  const prefixes = cleanPrefixes(rawPrefixes);
  const result: string[] = [];
  for (const prefix of prefixes) {
    for (const day of days) {
      result.push(`${prefix}/${day}`);
    }
  }
  return result;
};

/** @hime5 cloudflare-logs.window.test.offset-arb */
const offsetArb = oneof(
  integer({ min: -TWENTY_FIVE * DAY_MS, max: LATEST_DAYS * DAY_MS }),
  constantFrom(NO_AMOUNT, -DEFAULT_RETENTION_MS, -DEFAULT_RETENTION_MS - PLACE_STEP),
);

/** @hime5 cloudflare-logs.window.test.split-plan-arb */
const splitPlanArb = record({
  now: integer({ min: MIN_EPOCH_MS, max: MAX_EPOCH_MS }),
  fromOffset: offsetArb,
  toOffset: offsetArb,
  useCustomRetention: boolean(),
  customRetentionMs: integer({ min: SINGLE_UNIT, max: FOURTEEN * DAY_MS }),
}).map((sample): SplitPlan => {
  if (sample.useCustomRetention) {
    return {
      from: sample.now + sample.fromOffset,
      to: sample.now + sample.toOffset,
      now: sample.now,
      retentionMs: sample.customRetentionMs,
    };
  }
  return {
    from: sample.now + sample.fromOffset,
    to: sample.now + sample.toOffset,
    now: sample.now,
  };
});

oracleProperty({
  id: "cloudflare-logs.window.split-time-window",
  owns: ["src/window/window.ts#splitTimeWindow"],
  law: {
    statement:
      "splitTimeWindow returns none for inverted ranges, clamps telemetry to [now - retentionMs, now], and covers the archive up to the millisecond before the retention boundary, so no time is read twice and none is left out.",
    authority: AUTHORITY,
    limits:
      "Evaluated on generated millisecond timestamps with default and custom retention spans.",
  },
  histories: {
    arbitrary: splitPlanArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (plan) => expectedSplit(plan),
  driver: (plan, observe) => {
    const result = splitTimeWindow(plan);
    observe("telemetry", toObservedRange(result.telemetry));
    observe("archive", toObservedRange(result.archive));
  },
  check: (_plan, observations, expected) =>
    combineVerdicts([
      checkField({
        observations,
        checkpoint: "telemetry",
        law: "telemetry window matches retention and now clamping",
        expected: expected.telemetry,
      }),
      checkField({
        observations,
        checkpoint: "archive",
        law: "archive window ends just before the retention boundary",
        expected: expected.archive,
      }),
    ]),
});

/** @hime5 cloudflare-logs.window.test.prefix-plan-arb */
const prefixPlanArb = record({
  startMs: integer({ min: MIN_EPOCH_MS, max: MAX_EPOCH_MS }),
  spanMs: integer({ min: -BOTH_SIDES * DAY_MS, max: LATEST_DAYS * DAY_MS }),
  prefixes: array(constantFrom(...RAW_PREFIXES), {
    minLength: LOWEST_ALLOWED,
    maxLength: MAX_PREFIX_COUNT,
  }),
}).map((sample) => ({
  from: sample.startMs,
  to: sample.startMs + sample.spanMs,
  prefixes: sample.prefixes,
}));

oracleProperty({
  id: "cloudflare-logs.window.archive-date-prefixes",
  owns: ["src/window/window.ts#archiveDatePrefixes"],
  law: {
    statement:
      "archiveDatePrefixes returns an empty list for inverted ranges and otherwise emits the ordered Cartesian product of trimmed, trailing-slash-stripped, deduplicated non-empty prefixes and overlapping UTC YYYYMMDD dates.",
    authority: AUTHORITY,
    limits: "Evaluated on generated UTC ranges between 2020 and 2030 and sampled prefix lists.",
  },
  histories: {
    arbitrary: prefixPlanArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (plan) => expectedArchivePrefixes(plan.from, plan.to, plan.prefixes),
  driver: (plan, observe) => {
    observe("prefixes", archiveDatePrefixes({ from: plan.from, to: plan.to }, plan.prefixes));
  },
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "prefixes",
      law: "archive date prefixes match normalized prefix and UTC day expansion",
      expected,
    }),
});
