import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Array as Arr, Struct, pipe } from "effect";
import { array, boolean, constantFrom, integer, record, stringMatching } from "fast-check";

import { redactLines, redactString, redactValue } from "./redact.ts";

/** @hime5 cloudflare-logs.redact.test.runs */
const RUNS = 100;

/** @hime5 cloudflare-logs.redact.test.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 cloudflare-logs.redact.test.max-parts */
const MAX_PARTS = 4;

/** @hime5 cloudflare-logs.redact.test.min-status */
const MIN_STATUS = 100;

/** @hime5 cloudflare-logs.redact.test.max-status */
const MAX_STATUS = 599;

/** @hime5 cloudflare-logs.redact.test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 cloudflare-logs.redact.test.authority */
const AUTHORITY = "tools/cloudflare-logs/AGENTS.md and repository#2281";

/** @hime5 cloudflare-logs.redact.test.token-pattern */
const SAFE_TOKEN = /^[a-z0-9_-]{1,12}$/u;

/** @hime5 cloudflare-logs.redact.test.param-kind */
type ParamKind = "token" | "context" | "mode" | "code";

/** @hime5 cloudflare-logs.redact.test.param-kinds */
const PARAM_KINDS: readonly ParamKind[] = ["token", "context", "mode", "code"];

/** @hime5 cloudflare-logs.redact.test.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

/** @hime5 cloudflare-logs.redact.test.param-pair */
interface ParamPair {
  readonly key: ParamKind;
  readonly value: string;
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

const formatPair = (pair: ParamPair): string => `${pair.key}=${pair.value}`;

const redactPair = (pair: ParamPair): string => {
  if (pair.key === "token" || pair.key === "context") {
    return `${pair.key}=***`;
  }
  return `${pair.key}=${pair.value}`;
};

const joinGroup = (group: readonly ParamPair[], format: (pair: ParamPair) => string): string =>
  pipe(
    group,
    Arr.map((pair) => format(pair)),
    Arr.join("&"),
  );

const joinGroups = (
  groups: readonly (readonly ParamPair[])[],
  format: (pair: ParamPair) => string,
): string =>
  pipe(
    groups,
    Arr.map((group) => joinGroup(group, format)),
    Arr.join(" "),
  );

/** @hime5 cloudflare-logs.redact.test.param-pair-arb */
const paramPairArb = record({
  key: constantFrom(...PARAM_KINDS),
  value: stringMatching(SAFE_TOKEN),
});

/** @hime5 cloudflare-logs.redact.test.group-arb */
const groupArb = array(paramPairArb, { minLength: SINGLE_UNIT, maxLength: MAX_PARTS });

/** @hime5 cloudflare-logs.redact.test.string-plan-arb */
const stringPlanArb = record({
  host: stringMatching(SAFE_TOKEN),
  path: stringMatching(SAFE_TOKEN),
  querySecret: stringMatching(SAFE_TOKEN),
  queryCode: stringMatching(SAFE_TOKEN),
  groups: array(groupArb, { minLength: SINGLE_UNIT, maxLength: MAX_PARTS }),
});

oracleProperty({
  id: "cloudflare-logs.redact.redact-string",
  owns: ["src/redact/redact.ts#redactString"],
  law: {
    statement:
      "redactString strips query strings from full URLs and non-URL paths containing '?', and replaces token= and context= values in space- and &-delimited segments with '***' while preserving unrelated parameters.",
    authority: AUTHORITY,
    limits: "Evaluated on generated alphanumeric hosts, paths, and key=value segment groups.",
  },
  histories: {
    arbitrary: stringPlanArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (plan) => ({
    url: `https://${plan.host}.example.com/${plan.path}`,
    pathQuery: `/${plan.path}`,
    segments: joinGroups(plan.groups, redactPair),
  }),
  driver: (plan, observe) => {
    const rawUrl = `https://${plan.host}.example.com/${plan.path}?token=${plan.querySecret}&code=${plan.queryCode}`;
    const rawPath = `/${plan.path}?code=${plan.querySecret}`;
    const rawSegments = joinGroups(plan.groups, formatPair);
    observe("url", redactString(rawUrl));
    observe("pathQuery", redactString(rawPath));
    observe("segments", redactString(rawSegments));
  },
  check: (_plan, observations, expected) =>
    combineVerdicts([
      checkField({
        observations,
        checkpoint: "url",
        law: "full URL query string is stripped",
        expected: expected.url,
      }),
      checkField({
        observations,
        checkpoint: "pathQuery",
        law: "non-URL query suffix is stripped",
        expected: expected.pathQuery,
      }),
      checkField({
        observations,
        checkpoint: "segments",
        law: "token= and context= segments are masked while others stay intact",
        expected: expected.segments,
      }),
    ]),
});

/** @hime5 cloudflare-logs.redact.test.value-plan-arb */
const valuePlanArb = record({
  path: stringMatching(SAFE_TOKEN),
  secret: stringMatching(SAFE_TOKEN),
  benign: stringMatching(SAFE_TOKEN),
  status: integer({ min: MIN_STATUS, max: MAX_STATUS }),
  ok: boolean(),
});

oracleProperty({
  id: "cloudflare-logs.redact.redact-value",
  owns: ["src/redact/redact.ts#redactValue"],
  law: {
    statement:
      "redactValue recursively redacts strings inside nested objects and arrays while leaving numbers and booleans unchanged.",
    authority: AUTHORITY,
    limits:
      "Evaluated on generated nested records containing URLs, key=value strings, arrays, and primitives.",
  },
  histories: {
    arbitrary: valuePlanArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (plan) => ({
    url: `https://masseater.dev/${plan.path}`,
    items: [`token=***&ok=${plan.benign}`, plan.status, plan.ok, false],
    nested: { detail: "context=***", count: plan.status },
  }),
  driver: (plan, observe) => {
    const input = {
      url: `https://masseater.dev/${plan.path}?token=${plan.secret}`,
      items: [`token=${plan.secret}&ok=${plan.benign}`, plan.status, plan.ok, false],
      nested: { detail: `context=${plan.secret}`, count: plan.status },
    };
    observe("redacted", redactValue(input));
  },
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "redacted",
      law: "nested structure is recursively redacted with primitives preserved",
      expected,
    }),
});

/** @hime5 cloudflare-logs.redact.test.stack-line */
interface StackLine {
  readonly path: string;
  readonly secret: string;
  readonly kind: keyof typeof LINES;
}

/** @hime5 cloudflare-logs.redact.test.line-text */
type LineText = (line: StackLine) => string;

const frame: LineText = ({ path }) => `    at run (https://a.dev/${path}.js:1:2)`;

const prose: LineText = ({ path }) => `Error: which ${path}? it reads row?.${path} ?? none`;

const request: LineText = ({ path, secret }) => `GET /${path}?branch=${secret}&per_page=10 - 404`;

const answered: LineText = ({ path }) => `GET /${path} - 404`;

const opaque: LineText = ({ path, secret }) => `GET https://a.dev/${path}?${secret} failed`;

const failed: LineText = ({ path }) => `GET https://a.dev/${path} failed`;

/** @hime5 cloudflare-logs.redact.test.lines */
const LINES = {
  request: { raw: request, redacted: answered },
  opaque: { raw: opaque, redacted: failed },
  frame: { raw: frame, redacted: frame },
  prose: { raw: prose, redacted: prose },
};

/** @hime5 cloudflare-logs.redact.redact-test.line-kinds */
const LINE_KINDS = Struct.keys(LINES);

const rawLine: LineText = (line) => LINES[line.kind].raw(line);

const redactedLine: LineText = (line) => LINES[line.kind].redacted(line);

/** @hime5 cloudflare-logs.redact.test.lines-plan-arb */
const linesPlanArb = array(
  record({
    path: stringMatching(SAFE_TOKEN),
    secret: stringMatching(SAFE_TOKEN),
    kind: constantFrom(...LINE_KINDS),
  }),
  { minLength: SINGLE_UNIT, maxLength: MAX_PARTS },
);

oracleProperty({
  id: "cloudflare-logs.redact.redact-lines",
  owns: ["src/redact/redact.ts#redactLines", "src/redact/redact.ts#redactValue"],
  law: {
    statement:
      "redactLines and redactValue redact each line of a text alone, so a query is cut from the word that holds it, and the rest of that line and every other line, such as the frames of a stack or a sentence with a question mark, stay.",
    authority: "masseater/masseater.dev#2385",
    limits:
      "Evaluated on generated messages mixing request lines with queries, Chrome frames and sentences.",
  },
  histories: {
    arbitrary: linesPlanArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (lines) => pipe(lines, Arr.map(redactedLine), Arr.join("\n")),
  driver: (lines, observe) => {
    const text = pipe(lines, Arr.map(rawLine), Arr.join("\n"));
    observe("lines", redactLines(text));
    observe("value", redactValue({ stacktrace: text }));
  },
  check: (_plan, observations, expected) =>
    combineVerdicts([
      checkField({
        observations,
        checkpoint: "lines",
        law: "each line is redacted alone",
        expected,
      }),
      checkField({
        observations,
        checkpoint: "value",
        law: "a string in a value is redacted line by line",
        expected: { stacktrace: expected },
      }),
    ]),
});
