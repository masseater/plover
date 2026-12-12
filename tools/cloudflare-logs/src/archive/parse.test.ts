import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, Schema, pipe } from "effect";
import { array, constantFrom, integer, record, stringMatching } from "fast-check";

import { decompressArchiveBytes, parseArchiveNdjson } from "./parse.ts";

/** @hime5 cloudflare-logs.archive.parse.test.runs */
const RUNS = 100;

/** @hime5 cloudflare-logs.archive.parse.test.one */
const ONE = 1;

/** @hime5 cloudflare-logs.archive.parse.test.zero */
const ZERO = 0;

/** @hime5 cloudflare-logs.archive.parse.test.max-logs */
const MAX_LOGS = 3;

/** @hime5 cloudflare-logs.archive.parse.test.max-exceptions */
const MAX_EXCEPTIONS = 2;

/** @hime5 cloudflare-logs.archive.parse.test.min-epoch-ms */
const MIN_EPOCH_MS = 1_700_000_000_000;

/** @hime5 cloudflare-logs.archive.parse.test.max-epoch-ms */
const MAX_EPOCH_MS = 1_800_000_000_000;

/** @hime5 cloudflare-logs.archive.parse.test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [ONE];

/** @hime5 cloudflare-logs.archive.parse.test.authority */
const AUTHORITY = "tools/cloudflare-logs/AGENTS.md and repository#2281";

/** @hime5 cloudflare-logs.archive.parse.test.encoder */
const ENCODER = new TextEncoder();

/** @hime5 cloudflare-logs.archive.parse.test.encode-json */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/** @hime5 cloudflare-logs.archive.parse.test.word-pattern */
const WORD_PATTERN = /^[a-z0-9_-]{1,12}$/u;

/** @hime5 cloudflare-logs.archive.parse.test.outcomes */
const OUTCOMES: readonly string[] = ["ok", "exception", "exceededCpu"];

/** @hime5 cloudflare-logs.archive.parse.test.event-types */
const EVENT_TYPES: readonly string[] = ["fetch", "scheduled", "queue"];

/** @hime5 cloudflare-logs.archive.parse.test.log-levels */
const LOG_LEVELS: readonly string[] = ["debug", "log", "info", "warn", "error"];

/** @hime5 cloudflare-logs.archive.parse.test.level-order */
const LEVEL_PRIORITY: Readonly<Record<string, number>> = {
  debug: 0,
  log: 1,
  info: 2,
  warn: 3,
  error: 4,
};

/** @hime5 cloudflare-logs.archive.parse.test.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

/** @hime5 cloudflare-logs.archive.parse.test.trace-log-plan */
interface TraceLogPlan {
  readonly level: string;
  readonly words: readonly string[];
}

/** @hime5 cloudflare-logs.archive.parse.test.trace-exception-plan */
interface TraceExceptionPlan {
  readonly name: string;
  readonly message: string;
}

/** @hime5 cloudflare-logs.archive.parse.test.ndjson-plan */
interface NdjsonPlan {
  readonly traceTime: number;
  readonly eventType: string;
  readonly outcome: string;
  readonly scriptName: string;
  readonly logs: readonly TraceLogPlan[];
  readonly exceptions: readonly TraceExceptionPlan[];
  readonly genericTime: number;
  readonly genericLevel: string;
  readonly genericService: string;
  readonly genericMessage: string;
  readonly path: string;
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

const pickHighestLevel = (logs: readonly TraceLogPlan[]): string => {
  let chosen = "info";
  let highest = -ONE;
  for (const entry of logs) {
    const rank = LEVEL_PRIORITY[entry.level] ?? -ONE;
    if (highest < ZERO || rank > highest) {
      chosen = entry.level;
      highest = rank;
    }
  }
  return chosen;
};

const resolveErrorText = (plan: NdjsonPlan): Option.Option<string> => {
  const formatted = pipe(
    plan.exceptions,
    Arr.map((ex) => `${ex.name}: ${ex.message}`),
  );
  if (formatted.length > ZERO) {
    return Option.some(Arr.join(formatted, "; "));
  }
  if (plan.outcome === "ok") {
    return Option.none();
  }
  return Option.some(plan.outcome);
};

const resolveMessageText = (plan: NdjsonPlan, errorText: Option.Option<string>): string => {
  const logLines = pipe(
    plan.logs,
    Arr.map((entry) => Arr.join(entry.words, " ")),
  );
  if (logLines.length > ZERO) {
    return Arr.join(logLines, "\n");
  }
  return Option.getOrElse(errorText, () => `${plan.eventType} ${plan.outcome}`);
};

const buildRawLogs = (plan: NdjsonPlan): readonly Readonly<Record<string, unknown>>[] =>
  pipe(
    plan.logs,
    Arr.map((entry) => ({
      Level: entry.level,
      Message: [...entry.words],
      TimestampMs: plan.traceTime,
    })),
  );

const buildRawExceptions = (plan: NdjsonPlan): readonly Readonly<Record<string, unknown>>[] =>
  pipe(
    plan.exceptions,
    Arr.map((ex) => ({
      Name: ex.name,
      Message: ex.message,
      TimestampMs: plan.traceTime,
    })),
  );

const buildWorkersField = (
  plan: NdjsonPlan,
  rawEvent: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> => {
  const rawLogs = buildRawLogs(plan);
  const rawExceptions = buildRawExceptions(plan);
  const workers: Record<string, unknown> = {
    eventType: plan.eventType,
    outcome: plan.outcome,
    event: rawEvent,
  };
  if (rawLogs.length > ZERO) {
    workers["logs"] = rawLogs;
  }
  if (rawExceptions.length > ZERO) {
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
  const event: Record<string, unknown> = {
    time: plan.traceTime,
    level,
    service: plan.scriptName,
    message: resolveMessageText(plan, errorText),
    workers: buildWorkersField(plan, rawEvent),
    source: rawEvent,
    origin: "r2",
  };
  if (Option.isSome(errorText)) {
    event["error"] = errorText.value;
  }
  return event;
};

const expectedGenericEvent = (plan: NdjsonPlan): Readonly<Record<string, unknown>> => ({
  time: plan.genericTime,
  level: plan.genericLevel,
  service: plan.genericService,
  message: plan.genericMessage,
  source: { path: `/${plan.path}` },
  origin: "r2",
});

/** @hime5 cloudflare-logs.archive.parse.test.decompress-plan-arb */
const decompressPlanArb = record({
  time: integer({ min: MIN_EPOCH_MS, max: MAX_EPOCH_MS }),
  message: stringMatching(WORD_PATTERN),
  extra: stringMatching(WORD_PATTERN),
}).map(({ time, message, extra }) => ({
  payload: `{"time":${String(time)},"message":"${message} ${extra}"}\n`,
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

/** @hime5 cloudflare-logs.archive.parse.test.trace-log-arb */
const traceLogArb = record({
  level: constantFrom(...LOG_LEVELS),
  words: array(stringMatching(WORD_PATTERN), { minLength: ONE, maxLength: MAX_LOGS }),
});

/** @hime5 cloudflare-logs.archive.parse.test.trace-exception-arb */
const traceExceptionArb = record({
  name: stringMatching(WORD_PATTERN),
  message: stringMatching(WORD_PATTERN),
});

/** @hime5 cloudflare-logs.archive.parse.test.ndjson-plan-arb */
const ndjsonPlanArb = record({
  traceTime: integer({ min: MIN_EPOCH_MS, max: MAX_EPOCH_MS }),
  eventType: constantFrom(...EVENT_TYPES),
  outcome: constantFrom(...OUTCOMES),
  scriptName: stringMatching(WORD_PATTERN),
  logs: array(traceLogArb, { minLength: ZERO, maxLength: MAX_LOGS }),
  exceptions: array(traceExceptionArb, { minLength: ZERO, maxLength: MAX_EXCEPTIONS }),
  genericTime: integer({ min: MIN_EPOCH_MS, max: MAX_EPOCH_MS }),
  genericLevel: constantFrom(...LOG_LEVELS),
  genericService: stringMatching(WORD_PATTERN),
  genericMessage: stringMatching(WORD_PATTERN),
  path: stringMatching(WORD_PATTERN),
});

oracleProperty({
  id: "cloudflare-logs.archive.parse-archive-ndjson",
  owns: ["src/archive/parse.ts#parseArchiveNdjson"],
  law: {
    statement:
      "parseArchiveNdjson skips blank and malformed lines, parses Workers trace records with error/level/message precedence, and parses generic log records with origin 'r2'.",
    authority: AUTHORITY,
    limits:
      "Evaluated on generated mixed NDJSON containing trace, generic, blank, and malformed lines.",
  },
  histories: {
    arbitrary: ndjsonPlanArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (plan) => [expectedTraceEvent(plan), expectedGenericEvent(plan)],
  driver: (plan, observe) =>
    Effect.runPromise(
      Effect.gen(function* runParse() {
        const traceLine = yield* encodeJson({
          EventTimestampMs: plan.traceTime,
          EventType: plan.eventType,
          Outcome: plan.outcome,
          ScriptName: plan.scriptName,
          Event: { Request: { Method: "GET", URL: `https://masseater.dev/${plan.path}` } },
          Logs: buildRawLogs(plan),
          Exceptions: buildRawExceptions(plan),
        });
        const genericLine = yield* encodeJson({
          time: plan.genericTime,
          level: plan.genericLevel,
          service: plan.genericService,
          message: plan.genericMessage,
          source: { path: `/${plan.path}` },
        });
        const ndjson = Arr.join(["", "not-json", traceLine, genericLine, "   "], "\n");
        observe("events", parseArchiveNdjson(ndjson));
      }),
    ),
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "events",
      law: "parsed NDJSON events match trace and generic normalization rules",
      expected,
    }),
});
