import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Array as Arr, Number as Num, Option, Record as Rec, String as Str, pipe } from "effect";
import { array, boolean, constantFrom, integer, record, stringMatching } from "fast-check";

import { matchesEventFilter } from "./filter.ts";
import { mergeLogEvents } from "./merge.ts";
import type { LogOrigin } from "./parse.ts";

/** @hime5 cloudflare-logs.archive.filter.test.runs */
const RUNS = 100;

/** @hime5 cloudflare-logs.archive.filter.test.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 cloudflare-logs.archive.filter.test.no-amount */
const NO_AMOUNT = 0;

/** @hime5 cloudflare-logs.archive.filter.test.origin */
const ORIGIN = 0;

/** @hime5 cloudflare-logs.archive.filter.test.no-entries */
const NO_ENTRIES = 0;

/** @hime5 cloudflare-logs.archive.filter.test.lowest-allowed */
const LOWEST_ALLOWED = 0;

/** @hime5 cloudflare-logs.archive.filter.test.only-entry */
const ONLY_ENTRY = 1;

/** @hime5 cloudflare-logs.archive.filter.test.neg-one */
const NEG_ONE = -1;

/** @hime5 cloudflare-logs.archive.filter.test.max-events */
const MAX_EVENTS = 6;

/** @hime5 cloudflare-logs.archive.filter.test.max-limit */
const MAX_LIMIT = 8;

/** @hime5 cloudflare-logs.archive.filter.test.min-time */
const MIN_TIME = 1000;

/** @hime5 cloudflare-logs.archive.filter.test.max-time */
const MAX_TIME = 1020;

/** @hime5 cloudflare-logs.archive.filter.test.time-pad */
const TIME_PAD = 5;

/** @hime5 cloudflare-logs.archive.filter.test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 cloudflare-logs.archive.filter.test.authority */
const AUTHORITY = "tools/cloudflare-logs/AGENTS.md and repository#2281";

/** @hime5 cloudflare-logs.archive.filter.test.token-pattern */
const TOKEN_PATTERN = /^[a-z0-9]{2,8}$/u;

/** @hime5 cloudflare-logs.archive.filter.test.services */
const SERVICES: readonly string[] = ["masseater-api-prod", "masseater-web", "cron-worker"];

/** @hime5 cloudflare-logs.archive.filter.test.service-filters */
const SERVICE_FILTERS: readonly string[] = ["", "masseater-api", "masseater", "other-worker"];

/** @hime5 cloudflare-logs.archive.filter.test.levels */
const LEVELS: readonly string[] = ["debug", "info", "warn", "error"];

/** @hime5 cloudflare-logs.archive.filter.test.messages */
const MESSAGES: readonly string[] = ["failed", "older", "newest", "started"];

/** @hime5 cloudflare-logs.archive.filter.test.needle-source */
type NeedleSource =
  | "empty"
  | "message"
  | "error"
  | "workers"
  | "source"
  | "status"
  | "cached"
  | "missing";

/** @hime5 cloudflare-logs.archive.filter.test.needle-sources */
const NEEDLE_SOURCES: readonly NeedleSource[] = [
  "empty",
  "message",
  "error",
  "workers",
  "source",
  "status",
  "cached",
  "missing",
];

/** @hime5 cloudflare-logs.archive.filter.test.min-status */
const MIN_STATUS = 200;

/** @hime5 cloudflare-logs.archive.filter.test.max-status */
const MAX_STATUS = 599;

/** @hime5 cloudflare-logs.archive.filter.test.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

/** @hime5 cloudflare-logs.archive.filter.test.plain-event */
interface PlainEvent {
  readonly time: number;
  readonly level: string;
  readonly service: string;
  readonly message: string;
  readonly workers: Readonly<{ event: Readonly<{ RayID: string }> }>;
  readonly origin: LogOrigin;
}

/** @hime5 cloudflare-logs.archive.filter.test.merge-plan */
interface MergePlan {
  readonly telemetry: readonly PlainEvent[];
  readonly archive: readonly PlainEvent[];
  readonly limit: number;
}

/** @hime5 cloudflare-logs.archive.filter.test.merge-outcome */
interface MergeOutcome {
  readonly events: readonly PlainEvent[];
  readonly isCut: boolean;
}

/** @hime5 cloudflare-logs.archive.filter.test.filter-event-input */
interface FilterEventInput {
  readonly time: number;
  readonly level: string;
  readonly service?: string;
  readonly message: string;
  readonly error: string;
  readonly workers: unknown;
  readonly source: unknown;
  readonly origin: LogOrigin;
}

/** @hime5 cloudflare-logs.archive.filter.test.filter-plan */
interface FilterPlan {
  readonly eventTime: number;
  readonly from: number;
  readonly to: number;
  readonly eventService: string;
  readonly filterService: string;
  readonly messageToken: string;
  readonly errorToken: string;
  readonly workersToken: string;
  readonly sourceToken: string;
  readonly status: number;
  readonly cached: boolean;
  readonly needleSource: NeedleSource;
}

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

const resolveNeedle = (plan: FilterPlan): string => {
  const needles: Readonly<Record<FilterPlan["needleSource"], string>> = {
    empty: "",
    message: Str.toUpperCase(plan.messageToken),
    error: Str.toUpperCase(plan.errorToken),
    workers: plan.workersToken,
    source: plan.sourceToken,
    status: String(plan.status),
    cached: String(plan.cached),
    missing: "zzzz-not-present",
  };
  return needles[plan.needleSource];
};

const compareStrings = (left: string, right: string): number => {
  if (left < right) {
    return NEG_ONE;
  }
  if (left > right) {
    return SINGLE_UNIT;
  }
  return NO_AMOUNT;
};

const compareMergedEvents = (left: PlainEvent, right: PlainEvent): number => {
  const comparisons = [
    right.time - left.time,
    compareStrings(left.service, right.service),
    compareStrings(left.level, right.level),
    compareStrings(left.message, right.message),
    compareStrings(left.origin, right.origin),
  ];
  for (const delta of comparisons) {
    if (delta !== ORIGIN) {
      return delta;
    }
  }
  return NO_AMOUNT;
};

const withoutCopies = (events: readonly PlainEvent[]): PlainEvent[] => {
  const seen = new Set<string>();
  const kept: PlainEvent[] = [];
  for (const event of events) {
    const key = `${String(event.time)}\0${event.service}\0${event.message}\0${event.level}\0${event.workers.event.RayID}`;
    if (!seen.has(key)) {
      seen.add(key);
      kept.push(event);
    }
  }
  return kept;
};

const expectedMerge = (plan: MergePlan): MergeOutcome => {
  const merged = [...plan.telemetry, ...withoutCopies(plan.archive)];
  merged.sort(compareMergedEvents);
  return { events: Arr.take(merged, plan.limit), isCut: merged.length >= plan.limit };
};

/** @hime5 cloudflare-logs.archive.filter.test.filter-plan-arb */
const filterPlanArb = record({
  eventTime: integer({ min: MIN_TIME, max: MAX_TIME }),
  from: integer({ min: MIN_TIME - TIME_PAD, max: MAX_TIME + TIME_PAD }),
  to: integer({ min: MIN_TIME - TIME_PAD, max: MAX_TIME + TIME_PAD }),
  eventService: constantFrom(...SERVICES, ""),
  filterService: constantFrom(...SERVICE_FILTERS),
  messageToken: stringMatching(TOKEN_PATTERN),
  errorToken: stringMatching(TOKEN_PATTERN),
  workersToken: stringMatching(TOKEN_PATTERN),
  sourceToken: stringMatching(TOKEN_PATTERN),
  status: integer({ min: MIN_STATUS, max: MAX_STATUS }),
  cached: boolean(),
  needleSource: constantFrom(...NEEDLE_SOURCES),
});

oracleProperty({
  id: "cloudflare-logs.archive.matches-event-filter",
  owns: ["src/archive/filter.ts#matchesEventFilter"],
  law: {
    statement:
      "matchesEventFilter returns true iff event.time is within [from, to], filter.service is empty or a substring of event.service, and filter.needle is empty or a case-insensitive substring of searchable text in message, error, workers, or source.",
    authority: AUTHORITY,
    limits:
      "Evaluated on generated events with structured workers/source payloads and filter combinations.",
  },
  histories: {
    arbitrary: filterPlanArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (plan) => {
    const inBounds = Num.between({ minimum: plan.from, maximum: plan.to })(plan.eventTime);
    const serviceOk =
      plan.filterService.length === NO_ENTRIES ||
      Str.includes(plan.filterService)(plan.eventService);
    const needle = Str.toLowerCase(resolveNeedle(plan));
    const haystackParts = [
      `msg-${plan.messageToken}`,
      `err-${plan.errorToken}`,
      "fetch",
      plan.workersToken,
      plan.sourceToken,
      String(plan.status),
      String(plan.cached),
    ];
    const haystack = Str.toLowerCase(Arr.join(haystackParts, "\n"));
    const needleOk = needle.length === NO_ENTRIES || Str.includes(needle)(haystack);
    return inBounds && serviceOk && needleOk;
  },
  driver: (plan, observe) => {
    const event: FilterEventInput = {
      time: plan.eventTime,
      level: "error",
      ...Rec.getSomes({ service: Option.liftPredicate(plan.eventService, Str.isNonEmpty) }),
      message: `msg-${plan.messageToken}`,
      error: `err-${plan.errorToken}`,
      workers: { eventType: "fetch", logs: [{ Message: [plan.workersToken] }] },
      source: { region: plan.sourceToken, status: plan.status, cached: plan.cached },
      origin: "r2",
    };
    const filter = {
      service: plan.filterService,
      needle: resolveNeedle(plan),
      from: plan.from,
      to: plan.to,
    };
    observe("matched", matchesEventFilter(filter)(event));
  },
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "matched",
      law: "event filter matches time bounds, service substring, and case-insensitive needle",
      expected,
    }),
});

/** @hime5 cloudflare-logs.archive.filter.test.event-base-arb */
const eventBaseArb = record({
  time: integer({ min: MIN_TIME, max: MAX_TIME }),
  level: constantFrom(...LEVELS),
  service: constantFrom(...SERVICES),
  message: constantFrom(...MESSAGES),
  ray: constantFrom("ray-1", "ray-2"),
});

const withOrigin = (
  items: readonly {
    readonly time: number;
    readonly level: string;
    readonly service: string;
    readonly message: string;
    readonly ray: string;
  }[],
  origin: LogOrigin,
): readonly PlainEvent[] =>
  pipe(
    items,
    Arr.map((item) => ({
      time: item.time,
      level: item.level,
      service: item.service,
      message: item.message,
      workers: { event: { RayID: item.ray } },
      origin,
    })),
  );

/** @hime5 cloudflare-logs.archive.filter.test.merge-plan-arb */
const mergePlanArb = record({
  telemetry: array(eventBaseArb, { minLength: LOWEST_ALLOWED, maxLength: MAX_EVENTS }).map(
    (items) => withOrigin(items, "telemetry"),
  ),
  archive: array(eventBaseArb, { minLength: LOWEST_ALLOWED, maxLength: MAX_EVENTS }).map((items) =>
    withOrigin([...items, ...Arr.take(items, ONLY_ENTRY)], "r2"),
  ),
  limit: integer({ min: SINGLE_UNIT, max: MAX_LIMIT }),
});

oracleProperty({
  id: "cloudflare-logs.archive.merge-log-events",
  owns: ["src/archive/merge.ts#mergeLogEvents"],
  law: {
    statement:
      "mergeLogEvents keeps every telemetry event and one of each group of equal archive events, sorts by time descending then service/level/message/origin ascending, takes the first limit events, and says that the list is cut when it reaches the limit.",
    authority: AUTHORITY,
    limits:
      "Evaluated on generated telemetry and archive event lists with overlapping timestamps, fields and Ray IDs.",
  },
  histories: {
    arbitrary: mergePlanArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: expectedMerge,
  driver: (plan, observe) => {
    observe("merged", mergeLogEvents(plan.telemetry, plan.archive, plan.limit));
  },
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "merged",
      law: "merged events are ordered, cut at the limit and free of archive copies",
      expected,
    }),
});
