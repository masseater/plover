import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, Record as Rec, Schema, String as Str, pipe } from "effect";
import { array, constantFrom, integer, oneof, record, stringMatching } from "fast-check";

import { decompressArchiveBytes, parseArchiveNdjson } from "./parse.ts";

/** @hime5 cloudflare-logs.archive.parse.test.runs */
const RUNS = 300;

/** @hime5 cloudflare-logs.archive.parse.test.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 cloudflare-logs.archive.parse.test.place-step */
const PLACE_STEP = 1;

/** @hime5 cloudflare-logs.archive.parse.test.origin */
const ORIGIN = 0;

/** @hime5 cloudflare-logs.archive.parse.test.no-entries */
const NO_ENTRIES = 0;

/** @hime5 cloudflare-logs.archive.parse.test.lowest-allowed */
const LOWEST_ALLOWED = 0;

/** @hime5 cloudflare-logs.archive.parse.test.max-logs */
const MAX_LOGS = 3;

/** @hime5 cloudflare-logs.archive.parse.test.max-exceptions */
const MAX_EXCEPTIONS = 2;

/** @hime5 cloudflare-logs.archive.parse.test.min-epoch-ms */
const MIN_EPOCH_MS = 1_700_000_000_000;

/** @hime5 cloudflare-logs.archive.parse.test.max-epoch-ms */
const MAX_EPOCH_MS = 1_800_000_000_000;

/** @hime5 cloudflare-logs.archive.parse.test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 cloudflare-logs.archive.parse.test.authority */
const AUTHORITY = "tools/cloudflare-logs/AGENTS.md and repository#2281";

/** @hime5 cloudflare-logs.archive.parse.test.encoder */
const ENCODER = new TextEncoder();

const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/** @hime5 cloudflare-logs.archive.parse.test.word-pattern */
const WORD_PATTERN = /^[a-z0-9_-]{1,12}$/u;

/** @hime5 cloudflare-logs.archive.parse.test.outcomes */
const OUTCOMES: readonly string[] = ["ok", "exception", "exceededCpu"];

/** @hime5 cloudflare-logs.archive.parse.test.event-types */
const EVENT_TYPES: readonly string[] = ["fetch", "scheduled", "queue"];

/** @hime5 cloudflare-logs.archive.parse.test.log-levels */
const LOG_LEVELS: readonly string[] = ["debug", "log", "info", "warn", "warning", "error", "trace"];

/** @hime5 cloudflare-logs.archive.parse.test.level-order */
const LEVEL_PRIORITY: Readonly<Record<string, number>> = {
  debug: 0,
  log: 1,
  info: 2,
  warn: 3,
  warning: 3,
  error: 4,
};

/** @hime5 cloudflare-logs.archive.parse.test.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

/** @hime5 cloudflare-logs.archive.parse.test.message-part */
interface MessagePart {
  readonly raw: unknown;
  readonly text: string;
}

/** @hime5 cloudflare-logs.archive.parse.test.trace-log-plan */
interface TraceLogPlan {
  readonly level: string;
  readonly shape: "capitalized" | "lower" | "text" | "entry" | "number" | "nothing";
  readonly parts: readonly MessagePart[];
}

/** @hime5 cloudflare-logs.archive.parse.test.trace-exception-plan */
interface TraceExceptionPlan {
  readonly name: string;
  readonly message: string;
  readonly shape: "both" | "lower" | "name" | "message" | "entry";
}

/** @hime5 cloudflare-logs.archive.parse.test.ndjson-plan */
interface NdjsonPlan {
  readonly traceTime: number;
  readonly eventType: string;
  readonly outcome: string;
  readonly scriptName: string;
  readonly logs: readonly TraceLogPlan[];
  readonly exceptions: readonly TraceExceptionPlan[];
  readonly path: string;
  readonly absent: "nothing" | "EventType" | "Outcome" | "ScriptName";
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

const gzipUtf8 = (text: string): Effect.Effect<Uint8Array> =>
  Effect.promise(() =>
    new Response(
      new Blob([ENCODER.encode(text)]).stream().pipeThrough(new CompressionStream("gzip")),
    ).arrayBuffer(),
  ).pipe(Effect.map((buffer) => new Uint8Array(buffer)));

/** @hime5 cloudflare-logs.archive.parse.test.silent-shapes */
const SILENT_SHAPES: readonly TraceLogPlan["shape"][] = ["number", "nothing"];

/** @hime5 cloudflare-logs.archive.parse.test.unleveled-shapes */
const UNLEVELED_SHAPES: readonly TraceLogPlan["shape"][] = ["entry", "nothing"];

const textOf = ({ parts, shape }: TraceLogPlan): string =>
  pipe(
    parts,
    Arr.filter(() => !Arr.contains(SILENT_SHAPES, shape)),
    Arr.map(({ text }) => text),
    Arr.filter(Str.isNonEmpty),
    Arr.join(" "),
  );

const pickHighestLevel = (logs: readonly TraceLogPlan[]): string => {
  let chosen = "info";
  let highest = -PLACE_STEP;
  for (const entry of logs) {
    const rank = LEVEL_PRIORITY[entry.level] ?? -PLACE_STEP;
    if (!Arr.contains(UNLEVELED_SHAPES, entry.shape) && (highest < ORIGIN || rank > highest)) {
      chosen = entry.level;
      highest = rank;
    }
  }
  return chosen;
};

const exceptionText = ({ name, message, shape }: TraceExceptionPlan): string => {
  const texts: Readonly<Record<typeof shape, string>> = {
    both: `${name}: ${message}`,
    lower: `${name}: ${message}`,
    name,
    message,
    entry: message,
  };
  return texts[shape];
};

const outcomeOf = ({ absent, outcome }: NdjsonPlan): Option.Option<string> =>
  Option.liftPredicate(outcome, () => absent !== "Outcome");

const eventTypeOf = ({ absent, eventType }: NdjsonPlan): Option.Option<string> =>
  Option.liftPredicate(eventType, () => absent !== "EventType");

const resolveErrorText = (plan: NdjsonPlan): Option.Option<string> => {
  const formatted = pipe(plan.exceptions, Arr.map(exceptionText));
  if (formatted.length > NO_ENTRIES) {
    return Option.some(Arr.join(formatted, "; "));
  }
  return outcomeOf(plan).pipe(Option.filter((outcome) => outcome !== "ok"));
};

const resolveMessageText = (
  plan: NdjsonPlan,
  errorText: Option.Option<string>,
): Option.Option<string> => {
  const logLines = pipe(plan.logs, Arr.map(textOf), Arr.filter(Str.isNonEmpty));
  if (logLines.length > NO_ENTRIES) {
    return Option.some(Arr.join(logLines, "\n"));
  }
  return pipe(
    errorText,
    Option.orElse(() =>
      pipe(
        eventTypeOf(plan),
        Option.map((eventType) =>
          Option.match(outcomeOf(plan), {
            onNone: () => eventType,
            onSome: (outcome) => `${eventType} ${outcome}`,
          }),
        ),
      ),
    ),
  );
};

const rawLogOf =
  (time: number) =>
  (entry: TraceLogPlan): unknown => {
    const raws = pipe(
      entry.parts,
      Arr.map(({ raw }) => raw),
    );
    const shapes: Readonly<Record<TraceLogPlan["shape"], unknown>> = {
      capitalized: { Level: entry.level, Message: raws, TimestampMs: time },
      lower: { level: entry.level, message: raws },
      text: { Level: entry.level, Message: textOf(entry) },
      entry: textOf(entry),
      number: { Level: entry.level, Message: time },
      nothing: Option.getOrNull(Option.none()),
    };
    return shapes[entry.shape];
  };

const buildRawLogs = (plan: NdjsonPlan): readonly unknown[] =>
  pipe(plan.logs, Arr.map(rawLogOf(plan.traceTime)));

const rawExceptionOf = ({ name, message, shape }: TraceExceptionPlan): unknown => {
  const shapes: Readonly<Record<typeof shape, unknown>> = {
    both: { Name: name, Message: message },
    lower: { name, message },
    name: { Name: name },
    message: { Message: message },
    entry: message,
  };
  return shapes[shape];
};

const buildRawExceptions = (plan: NdjsonPlan): readonly unknown[] =>
  pipe(plan.exceptions, Arr.map(rawExceptionOf));

const buildWorkersField = (
  plan: NdjsonPlan,
  rawEvent: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> => {
  const rawLogs = buildRawLogs(plan);
  const rawExceptions = buildRawExceptions(plan);
  const workers: Record<string, unknown> = {
    ...Rec.getSomes({ eventType: eventTypeOf(plan), outcome: outcomeOf(plan) }),
    event: rawEvent,
  };
  if (rawLogs.length > NO_ENTRIES) {
    workers["logs"] = rawLogs;
  }
  if (rawExceptions.length > NO_ENTRIES) {
    workers["exceptions"] = rawExceptions;
  }
  return workers;
};

const expectedTraceEvent = (plan: NdjsonPlan): Readonly<Record<string, unknown>> => {
  const errorText = resolveErrorText(plan);
  const level = Option.match(errorText, {
    onSome: () => "error",
    onNone: () => pickHighestLevel(plan.logs),
  });
  const rawEvent = { Request: { Method: "GET", URL: `https://masseater.dev/${plan.path}` } };
  return {
    time: plan.traceTime,
    level,
    ...Rec.getSomes({
      service: Option.liftPredicate(plan.scriptName, () => plan.absent !== "ScriptName"),
      message: resolveMessageText(plan, errorText),
      error: errorText,
    }),
    workers: buildWorkersField(plan, rawEvent),
    origin: "r2",
  };
};

/** @hime5 cloudflare-logs.archive.parse.test.leads */
const LEADS = ["", "\u001F", "\u00CB"];

/** @hime5 cloudflare-logs.archive.parse.test.decompress-plan-arb */
const decompressPlanArb = record({
  time: integer({ min: MIN_EPOCH_MS, max: MAX_EPOCH_MS }),
  message: stringMatching(WORD_PATTERN),
  extra: stringMatching(WORD_PATTERN),
  lead: constantFrom(...LEADS),
}).map(({ time, message, extra, lead }) => ({
  payload: `${lead}{"time":${String(time)},"message":"${message} ${extra}"}\n`,
}));

oracleProperty({
  id: "cloudflare-logs.archive.decompress-archive-bytes",
  owns: ["src/archive/parse.ts#decompressArchiveBytes"],
  law: {
    statement:
      "decompressArchiveBytes round-trips both gzip-compressed payloads detected by magic bytes and plain UTF-8 payloads back to the original string.",
    authority: AUTHORITY,
    limits: "Evaluated on generated UTF-8 NDJSON payloads compressed with Web CompressionStream.",
  },
  histories: {
    arbitrary: decompressPlanArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (plan) => ({
    plain: plan.payload,
    gzipped: plan.payload,
  }),
  driver: (plan, observe) =>
    Effect.runPromise(
      Effect.gen(function* runDecompress() {
        const plainBytes = ENCODER.encode(plan.payload);
        const gzippedBytes = yield* gzipUtf8(plan.payload);
        const plainDecoded = yield* decompressArchiveBytes(plainBytes);
        const gzippedDecoded = yield* decompressArchiveBytes(gzippedBytes);
        observe("plain", plainDecoded);
        observe("gzipped", gzippedDecoded);
      }),
    ),
  check: (_plan, observations, expected) =>
    combineVerdicts([
      checkField({
        observations,
        checkpoint: "plain",
        law: "plain UTF-8 bytes decode identically",
        expected: expected.plain,
      }),
      checkField({
        observations,
        checkpoint: "gzipped",
        law: "gzip-compressed bytes decompress identically",
        expected: expected.gzipped,
      }),
    ]),
});

/** @hime5 cloudflare-logs.archive.parse.test.logged-parts */
const LOGGED_PARTS: readonly MessagePart[] = [
  { raw: 503, text: "503" },
  { raw: false, text: "false" },
  { raw: { status: 1 }, text: '{"status":1}' },
  { raw: "", text: "" },
];

/** @hime5 cloudflare-logs.archive.parse.test.message-part-arb */
const messagePartArb = oneof(
  stringMatching(WORD_PATTERN).map((word): MessagePart => ({ raw: word, text: word })),
  constantFrom(...LOGGED_PARTS),
);

/** @hime5 cloudflare-logs.archive.parse.test.log-shapes */
const LOG_SHAPES: readonly TraceLogPlan["shape"][] = [
  "capitalized",
  "lower",
  "text",
  "entry",
  "number",
  "nothing",
];

/** @hime5 cloudflare-logs.archive.parse.test.trace-log-arb */
const traceLogArb = record({
  level: constantFrom(...LOG_LEVELS),
  shape: constantFrom(...LOG_SHAPES),
  parts: array(messagePartArb, { minLength: LOWEST_ALLOWED, maxLength: MAX_LOGS }),
});

/** @hime5 cloudflare-logs.archive.parse.test.exception-shapes */
const EXCEPTION_SHAPES: readonly TraceExceptionPlan["shape"][] = [
  "both",
  "lower",
  "name",
  "message",
  "entry",
];

/** @hime5 cloudflare-logs.archive.parse.test.absent-fields */
const ABSENT_FIELDS: readonly NdjsonPlan["absent"][] = [
  "nothing",
  "EventType",
  "Outcome",
  "ScriptName",
];

/** @hime5 cloudflare-logs.archive.parse.test.trace-exception-arb */
const traceExceptionArb = record({
  name: stringMatching(WORD_PATTERN),
  message: stringMatching(WORD_PATTERN),
  shape: constantFrom(...EXCEPTION_SHAPES),
});

/** @hime5 cloudflare-logs.archive.parse.test.unreadable-lines */
const UNREADABLE_LINES = 2;

/** @hime5 cloudflare-logs.archive.parse.test.ndjson-plan-arb */
const ndjsonPlanArb = record({
  traceTime: integer({ min: MIN_EPOCH_MS, max: MAX_EPOCH_MS }),
  eventType: constantFrom(...EVENT_TYPES),
  outcome: constantFrom(...OUTCOMES),
  scriptName: stringMatching(WORD_PATTERN),
  logs: array(traceLogArb, { minLength: LOWEST_ALLOWED, maxLength: MAX_LOGS }),
  exceptions: array(traceExceptionArb, { minLength: LOWEST_ALLOWED, maxLength: MAX_EXCEPTIONS }),
  path: stringMatching(WORD_PATTERN),
  absent: constantFrom(...ABSENT_FIELDS),
});

oracleProperty({
  id: "cloudflare-logs.archive.parse-archive-ndjson",
  owns: ["src/archive/parse.ts#parseArchiveNdjson"],
  law: {
    statement:
      "parseArchiveNdjson parses Workers trace records with error/level/message precedence, leaves out blank lines, and counts the lines that are not JSON or have no time.",
    authority: AUTHORITY,
    limits:
      "Evaluated on generated mixed NDJSON containing trace records with every shape of log and exception entry and with absent fields, and blank, malformed and undated lines.",
  },
  histories: {
    arbitrary: ndjsonPlanArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (plan) => ({ events: [expectedTraceEvent(plan)], skipped: UNREADABLE_LINES }),
  driver: (plan, observe) =>
    Effect.runPromise(
      Effect.gen(function* runParse() {
        const named = {
          EventType: plan.eventType,
          Outcome: plan.outcome,
          ScriptName: plan.scriptName,
        };
        const traceLine = yield* encodeJson({
          ...pipe(
            named,
            Rec.filter((_value, field) => field !== plan.absent),
          ),
          EventTimestampMs: plan.traceTime,
          Event: { Request: { Method: "GET", URL: `https://masseater.dev/${plan.path}` } },
          Logs: buildRawLogs(plan),
          Exceptions: buildRawExceptions(plan),
        });
        const ndjson = Arr.join(["", "not-json", traceLine, `{"Outcome":"ok"}`, "   "], "\n");
        observe("archived", parseArchiveNdjson(ndjson));
      }),
    ),
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "archived",
      law: "the trace record is parsed and the unreadable lines are counted",
      expected,
    }),
});
