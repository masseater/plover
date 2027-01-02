import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Array as Arr, DateTime, Option, Record as Rec, String as Str, pipe } from "effect";
import { array, constantFrom, integer, record } from "fast-check";

import {
  logEntryOf,
  msOfSqlTime,
  raysOf,
  spanEntryOf,
  spanTraceIdsOf,
  timelineOf,
} from "./timeline.ts";
import type { Entry } from "./timeline.ts";

/** @hime5 cloudflare-logs.trace-timeline.test.runs */
const RUNS = 100;

/** @hime5 cloudflare-logs.trace-timeline.test.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 cloudflare-logs.trace-timeline.test.lowest-allowed */
const LOWEST_ALLOWED = 0;

/** @hime5 cloudflare-logs.trace-timeline.test.no-amount */
const NO_AMOUNT = 0;

/** @hime5 cloudflare-logs.trace-timeline.test.place-step */
const PLACE_STEP = 1;

/** @hime5 cloudflare-logs.trace-timeline.test.start-index */
const START_INDEX = 0;

/** @hime5 cloudflare-logs.trace-timeline.test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 cloudflare-logs.trace-timeline.test.authority */
const AUTHORITY = "tools/cloudflare-logs/AGENTS.md and masseater/masseater.dev#2660";

/** @hime5 cloudflare-logs.trace-timeline.test.min-epoch-ms */
const MIN_EPOCH_MS = 1_577_836_800_000;

/** @hime5 cloudflare-logs.trace-timeline.test.max-epoch-ms */
const MAX_EPOCH_MS = 1_893_456_000_000;

/** @hime5 cloudflare-logs.trace-timeline.test.max-duration-ms */
const MAX_DURATION_MS = 5000;

/** @hime5 cloudflare-logs.trace-timeline.test.max-entries */
const MAX_ENTRIES = 12;

/** @hime5 cloudflare-logs.trace-timeline.test.max-start-offset */
const MAX_START_OFFSET = 4;

/** @hime5 cloudflare-logs.trace-timeline.test.nanos-per-ms */
const NANOS_PER_MS = 1_000_000n;

/** @hime5 cloudflare-logs.trace-timeline.test.max-sub-ms-nanos */
const MAX_SUB_MS_NANOS = 999_999;

/** @hime5 cloudflare-logs.trace-timeline.test.rays */
const RAYS: readonly string[] = ["a6eb13971e81e762", "a6ea78af0dc22181", "a6e8c8c66e21575e"];

/** @hime5 cloudflare-logs.trace-timeline.test.browser-ray */
const BROWSER_RAY = "annotations.attributes.cloudflare.ray_id";

/** @hime5 cloudflare-logs.trace-timeline.test.wide-event */
const WIDE_EVENT = "wide_event";

/** @hime5 cloudflare-logs.trace-timeline.test.otlp-span */
const OTLP_SPAN = "otlp.span";

/** @hime5 cloudflare-logs.trace-timeline.test.messages */
const MESSAGES: readonly string[] = [OTLP_SPAN, "otlp.log", WIDE_EVENT, "request"];

/** @hime5 cloudflare-logs.trace-timeline.test.bad-times */
const BAD_TIMES: readonly string[] = ["not a time", "", "2026-13-45 99:99:99.999"];

/** @hime5 cloudflare-logs.trace-timeline.test.layers */
const LAYERS: readonly Entry["layer"][] = ["browser", "edge", "worker"];

/** @hime5 cloudflare-logs.trace-timeline.test.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

/** @hime5 cloudflare-logs.trace-timeline.test.observed-entry */
interface ObservedEntry {
  readonly layer: Entry["layer"];
  readonly name: string;
  readonly startMs: number;
  readonly durationMs: number;
  readonly ray: readonly string[];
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

const combineVerdicts = (verdicts: readonly Verdict[]): Verdict => {
  for (const verdict of verdicts) {
    if (verdict.kind === "violation") {
      return verdict;
    }
  }
  return pass;
};

const sqlTimeOf = (ms: number): string =>
  pipe(DateTime.formatIso(DateTime.makeUnsafe(ms)), Str.replace("T", " "), Str.replace("Z", ""));

const observedEntries = (entry: Option.Option<Entry>): readonly ObservedEntry[] =>
  pipe(
    entry,
    Option.map((found) => ({ ...found, ray: Option.toArray(found.ray) })),
    Option.toArray,
  );

/** @hime5 cloudflare-logs.trace-timeline.test.ray-attributes */
const rayAttributesArb = record({ [BROWSER_RAY]: constantFrom(...RAYS) }, { requiredKeys: [] });

/** @hime5 cloudflare-logs.trace-timeline.test.log-plan */
const logPlanArb = array(
  record({
    message: constantFrom(...MESSAGES),
    rayId: constantFrom("", ...RAYS),
    attributes: rayAttributesArb,
  }),
  { maxLength: MAX_ENTRIES },
);

/** @hime5 cloudflare-logs.trace-timeline.test.log-row */
interface LogRowPlan {
  readonly message: string;
  readonly rayId: string;
  readonly attributes: Readonly<Record<string, string>>;
}

const expectedRayOf = (row: LogRowPlan): string => {
  if (row.message === WIDE_EVENT) {
    return row.rayId;
  }
  return row.attributes[BROWSER_RAY] ?? "";
};

const expectedRays = (rows: readonly LogRowPlan[]): readonly string[] => {
  const rays: string[] = [];
  for (const row of rows) {
    const ray = expectedRayOf(row);
    if (ray !== "" && !rays.includes(ray)) {
      rays.push(ray);
    }
  }
  return rays;
};

oracleProperty({
  id: "cloudflare-logs.trace-timeline.rays-of",
  owns: ["src/trace-timeline/timeline.ts#raysOf"],
  law: {
    statement:
      "raysOf takes a Ray ID only from the row of a wide_event and from the browser's cloudflare.ray_id attribute, never from the row of an OTLP post, and lists each Ray ID once in the order first seen.",
    authority: AUTHORITY,
    limits: "Evaluated on generated rows of the OTLP, wide_event and other messages.",
  },
  histories: { arbitrary: logPlanArb, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: expectedRays,
  driver: (rows, observe) => {
    observe("rays", raysOf(rows));
  },
  check: (_rows, observations, expected) =>
    checkField({
      observations,
      checkpoint: "rays",
      law: "Ray IDs come from wide_event rows and browser attributes only",
      expected,
    }),
});

/** @hime5 cloudflare-logs.trace-timeline.test.time-plan */
const timePlanArb = record({
  ms: integer({ min: MIN_EPOCH_MS, max: MAX_EPOCH_MS }),
  bad: constantFrom(...BAD_TIMES),
});

oracleProperty({
  id: "cloudflare-logs.trace-timeline.ms-of-sql-time",
  owns: ["src/trace-timeline/timeline.ts#msOfSqlTime"],
  law: {
    statement:
      "msOfSqlTime reads the UTC time 'YYYY-MM-DD HH:MM:SS.mmm' of the SQL API as epoch milliseconds and returns none for any other text.",
    authority: AUTHORITY,
    limits: "Evaluated on millisecond times between 2020 and 2030 and on fixed malformed texts.",
  },
  histories: { arbitrary: timePlanArb, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: ({ ms }) => ({ good: [ms], bad: [] }),
  driver: ({ ms, bad }, observe) => {
    observe("good", pipe(sqlTimeOf(ms), msOfSqlTime, Option.toArray));
    observe("bad", Option.toArray(msOfSqlTime(bad)));
  },
  check: (_plan, observations, expected) =>
    combineVerdicts([
      checkField({
        observations,
        checkpoint: "good",
        law: "an SQL API time reads back as the same instant",
        expected: expected.good,
      }),
      checkField({
        observations,
        checkpoint: "bad",
        law: "malformed text reads as none",
        expected: expected.bad,
      }),
    ]),
});

/** @hime5 cloudflare-logs.trace-timeline.test.timeline-plan */
const timelinePlanArb = array(
  record({
    offset: integer({ min: LOWEST_ALLOWED, max: MAX_START_OFFSET }),
    layer: constantFrom(...LAYERS),
  }),
  { maxLength: MAX_ENTRIES },
);

const entriesOf = (
  plan: readonly { readonly offset: number; readonly layer: Entry["layer"] }[],
): readonly Entry[] =>
  pipe(
    plan,
    Arr.map(({ offset, layer }, index) => ({
      layer,
      name: String(index),
      startMs: MIN_EPOCH_MS + offset,
      durationMs: NO_AMOUNT,
      ray: Option.none(),
    })),
  );

const expectedOrder = (
  plan: readonly { readonly offset: number; readonly layer: Entry["layer"] }[],
): readonly string[] => {
  const order: string[] = [];
  for (let offset = NO_AMOUNT; offset <= MAX_START_OFFSET; offset += PLACE_STEP) {
    for (const [index, item] of plan.entries()) {
      if (item.offset === offset) {
        order.push(String(index));
      }
    }
  }
  return order;
};

oracleProperty({
  id: "cloudflare-logs.trace-timeline.timeline-of",
  owns: ["src/trace-timeline/timeline.ts#timelineOf"],
  law: {
    statement:
      "timelineOf returns every entry once, ordered by start time, and keeps the given order of entries that start at the same millisecond.",
    authority: AUTHORITY,
    limits: "Evaluated on up to 12 entries whose starts fall within 5 milliseconds.",
  },
  histories: { arbitrary: timelinePlanArb, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: expectedOrder,
  driver: (plan, observe) => {
    const ordered = timelineOf(entriesOf(plan));
    observe(
      "order",
      pipe(
        ordered,
        Arr.map(({ name }) => name),
      ),
    );
  },
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "order",
      law: "entries are ordered by start, ties kept in input order",
      expected,
    }),
});

/** @hime5 cloudflare-logs.trace-timeline.test.span-plan */
const spanPlanArb = record({
  spanName: constantFrom("cloudflare_request", "d1_query", "fetch"),
  url: constantFrom("", "https://med-db.masseater.dev/songs/13556"),
  ms: integer({ min: MIN_EPOCH_MS, max: MAX_EPOCH_MS }),
  durationMs: integer({ min: LOWEST_ALLOWED, max: MAX_DURATION_MS }),
  attributes: record(
    {
      "cloudflare.ray_id": constantFrom(...RAYS),
      "cloudflare.script_name": constantFrom("med-db-web"),
    },
    { requiredKeys: [] },
  ),
});

/** @hime5 cloudflare-logs.trace-timeline.test.span-row */
interface SpanPlan {
  readonly spanName: string;
  readonly url: string;
  readonly ms: number;
  readonly durationMs: number;
  readonly attributes: Readonly<Record<string, string>>;
}

const expectedSpanLayer = ({ attributes }: SpanPlan): Entry["layer"] => {
  if (Rec.has(attributes, "cloudflare.script_name")) {
    return "worker";
  }
  return "edge";
};

const expectedSpanName = ({ spanName, url }: SpanPlan): string => {
  if (url === "") {
    return spanName;
  }
  return `${spanName} ${url}`;
};

oracleProperty({
  id: "cloudflare-logs.trace-timeline.span-entry-of",
  owns: ["src/trace-timeline/timeline.ts#spanEntryOf"],
  law: {
    statement:
      "spanEntryOf puts a span of logs.traces on the worker layer when it names a Worker script and on the edge layer otherwise, names it by span name and URL, and keeps its start, duration and Ray ID.",
    authority: AUTHORITY,
    limits: "Evaluated on generated spans with and without a URL, a script name and a Ray ID.",
  },
  histories: { arbitrary: spanPlanArb, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: (plan) => [
    {
      layer: expectedSpanLayer(plan),
      name: expectedSpanName(plan),
      startMs: plan.ms,
      durationMs: plan.durationMs,
      ray: Option.toArray(Option.fromNullishOr(plan.attributes["cloudflare.ray_id"])),
    },
  ],
  driver: (plan, observe) => {
    const startTime = sqlTimeOf(plan.ms);
    const row = { ...plan, serviceName: "masseater.dev", startTime };
    observe("entry", pipe(row, spanEntryOf, observedEntries));
  },
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "entry",
      law: "a span becomes one entry of its layer",
      expected,
    }),
});

/** @hime5 cloudflare-logs.trace-timeline.test.log-entry-plan */
const logEntryPlanArb = record({
  message: constantFrom(OTLP_SPAN, WIDE_EVENT, "request"),
  ms: integer({ min: MIN_EPOCH_MS, max: MAX_EPOCH_MS }),
  subMsNanos: integer({ min: LOWEST_ALLOWED, max: MAX_SUB_MS_NANOS }),
  durationMs: integer({ min: LOWEST_ALLOWED, max: MAX_DURATION_MS }),
  ray: constantFrom(...RAYS),
  method: constantFrom("GET", "POST"),
});

/** @hime5 cloudflare-logs.trace-timeline.test.log-row-input */
interface LogRowInput {
  readonly message: string;
  readonly rayId: string;
  readonly attributes: Readonly<Record<string, unknown>>;
}

/** @hime5 cloudflare-logs.trace-timeline.test.log-entry-row */
interface LogEntryPlan {
  readonly message: string;
  readonly ms: number;
  readonly subMsNanos: number;
  readonly durationMs: number;
  readonly ray: string;
  readonly method: string;
}

/** @hime5 cloudflare-logs.trace-timeline.test.stream-ms */
const STREAM_MS = 7;

const nanosOf = (ms: number, subMsNanos: number): string =>
  String(BigInt(ms) * NANOS_PER_MS + BigInt(subMsNanos));

const logRowOf = (plan: LogEntryPlan): LogRowInput => {
  if (plan.message === OTLP_SPAN) {
    return {
      message: plan.message,
      rayId: RAYS[START_INDEX] ?? "",
      attributes: {
        "annotations.spanName": plan.method,
        "annotations.startTimeUnixNano": nanosOf(plan.ms, plan.subMsNanos),
        "annotations.endTimeUnixNano": nanosOf(plan.ms + plan.durationMs, plan.subMsNanos),
        [BROWSER_RAY]: plan.ray,
      },
    };
  }
  return {
    message: plan.message,
    rayId: plan.ray,
    attributes: {
      "annotations.method": plan.method,
      "annotations.route": "/_rpc",
      "annotations.timestampMs": plan.ms,
      "annotations.durationMs": plan.durationMs,
      "annotations.streamMs": STREAM_MS,
    },
  };
};

const expectedLogEntry = (plan: LogEntryPlan): readonly ObservedEntry[] => {
  if (plan.message === OTLP_SPAN) {
    return [
      {
        layer: "browser",
        name: plan.method,
        startMs: plan.ms,
        durationMs: plan.durationMs,
        ray: [plan.ray],
      },
    ];
  }
  if (plan.message === WIDE_EVENT) {
    return [
      {
        layer: "worker",
        name: `${plan.method} /_rpc`,
        startMs: plan.ms - plan.durationMs - STREAM_MS,
        durationMs: plan.durationMs,
        ray: [plan.ray],
      },
    ];
  }
  return [];
};

oracleProperty({
  id: "cloudflare-logs.trace-timeline.log-entry-of",
  owns: ["src/trace-timeline/timeline.ts#logEntryOf"],
  law: {
    statement:
      "logEntryOf puts a browser span on the browser layer with its start and length in whole milliseconds and the Ray ID it recorded, puts a wide_event, whose time is the end of the request, on the worker layer as method and route from the start of the request with the Ray ID of its row, and drops other rows.",
    authority: AUTHORITY,
    limits: "Evaluated on generated otlp.span, wide_event and request rows.",
  },
  histories: { arbitrary: logEntryPlanArb, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: expectedLogEntry,
  driver: (plan, observe) => {
    observe("entry", pipe(plan, logRowOf, logEntryOf, observedEntries));
  },
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "entry",
      law: "a log row becomes the entry of its layer or none",
      expected,
    }),
});

/** @hime5 cloudflare-logs.trace-timeline.test.trace-ids */
const TRACE_IDS: readonly string[] = [
  "b2f494705f17ec3ab6177087b1f0ade8",
  "d4051d539c8324518e2e2c74e6d299eb",
  "",
];

/** @hime5 cloudflare-logs.trace-timeline.test.trace-attributes */
const traceAttributesArb = record({ traceId: constantFrom(...TRACE_IDS) }, { requiredKeys: [] });

/** @hime5 cloudflare-logs.trace-timeline.test.span-trace-plan */
const spanTracePlanArb = array(traceAttributesArb, { maxLength: MAX_ENTRIES });

const expectedTraceIds = (plan: readonly Readonly<{ traceId?: string }>[]): readonly string[] => {
  const ids: string[] = [];
  for (const { traceId = "" } of plan) {
    if (traceId !== "" && !ids.includes(traceId)) {
      ids.push(traceId);
    }
  }
  return ids;
};

oracleProperty({
  id: "cloudflare-logs.trace-timeline.span-trace-ids-of",
  owns: ["src/trace-timeline/timeline.ts#spanTraceIdsOf"],
  law: {
    statement:
      "spanTraceIdsOf lists the non-empty traceId of each span of logs.traces once, in the order first seen, so the spans that carry a Ray ID lead to every span of their traces.",
    authority: AUTHORITY,
    limits: "Evaluated on generated spans with, without and with an empty traceId.",
  },
  histories: { arbitrary: spanTracePlanArb, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: expectedTraceIds,
  driver: (plan, observe) => {
    const rows = pipe(
      plan,
      Arr.map((attributes) => ({
        spanName: "cloudflare_request",
        serviceName: "edge_processing",
        startTime: "2026-12-24 01:18:02.381",
        durationMs: NO_AMOUNT,
        url: "",
        attributes,
      })),
    );
    observe("traceIds", spanTraceIdsOf(rows));
  },
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "traceIds",
      law: "trace IDs of the spans, each once",
      expected,
    }),
});
