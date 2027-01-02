import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";
import { array, constantFrom, integer, record } from "fast-check";

import { analyse } from "./analyse.ts";
import type { Occurrence } from "./occurrences.ts";
import type { Traced } from "./trace.ts";

/** @hime5 cloudflare-logs.issues.analyse.test.runs */
const RUNS = 100;

/** @hime5 cloudflare-logs.issues.analyse.test.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 cloudflare-logs.issues.analyse.test.lowest-allowed */
const LOWEST_ALLOWED = 0;

/** @hime5 cloudflare-logs.issues.analyse.test.max-frames */
const MAX_FRAMES = 4;

/** @hime5 cloudflare-logs.issues.analyse.test.max-line */
const MAX_LINE = 40;

/** @hime5 cloudflare-logs.issues.analyse.test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 cloudflare-logs.issues.analyse.test.types */
const TYPES: readonly string[] = [
  "TypeError",
  "PloverServerRejected",
  "PloverServerDefect",
  "PloverServerDenied",
  "PloverTransportFailure",
];

/** @hime5 cloudflare-logs.issues.analyse.test.installed */
const INSTALLED = "../../node_modules/.pnpm/@r_masseater+plover@0.5.4/node_modules/@r_masseater";

/** @hime5 cloudflare-logs.issues.analyse.test.files */
const FILES: readonly string[] = [
  "apps/med-db/src/todo.ts",
  "libs/plover-render/src/hydrate-page/rest-remote.ts",
  `${INSTALLED}/plover-render/src/hydrate-page/rest-remote.ts`,
  "node_modules/effect/dist/Effect.js",
  "libs/plover-render/src/hydrate-page/probe.ts",
  "libs/plover-worker/src/check-readiness/probe.ts",
  `${INSTALLED}/plover-render/src/hydrate-page/probe.ts`,
  `${INSTALLED}/plover-worker/src/check-readiness/probe.ts`,
];

/** @hime5 cloudflare-logs.issues.analyse.test.plover-types */
const PLOVER_TYPES: readonly string[] = [
  "PloverServerDefect",
  "PloverServerDenied",
  "PloverServerRejected",
  "PloverTransportFailure",
];

/** @hime5 cloudflare-logs.issues.analyse.test.outside-app */
const OUTSIDE_APP: readonly string[] = ["libs/plover", "node_modules"];

/** @hime5 cloudflare-logs.issues.analyse.test.probe-sources */
const PROBE_SOURCES: readonly string[] = [
  "libs/plover-worker/src/check-readiness/probe.ts",
  "libs/plover-render/src/hydrate-page/probe.ts",
  `${INSTALLED}/plover-worker/src/check-readiness/probe.ts`,
  `${INSTALLED}/plover-render/src/hydrate-page/probe.ts`,
];

/** @hime5 cloudflare-logs.issues.analyse.test.messages */
const MESSAGES: readonly string[] = ['HTTP 400 todo.add\n{"body":1}', "x is undefined"];

/** @hime5 cloudflare-logs.issues.analyse.test.frame-plan */
interface FramePlan {
  readonly file: string;
  readonly line: number;
}

/** @hime5 cloudflare-logs.issues.analyse.test.plan */
interface Plan {
  readonly type: string;
  readonly message: string;
  readonly frames: readonly FramePlan[];
}

const firstLineOf = (message: string): string =>
  pipe(
    Str.split(message, "\n"),
    Arr.head,
    Option.getOrElse(() => ""),
  );

const isApp = ({ file }: FramePlan): boolean =>
  !pipe(
    OUTSIDE_APP,
    Arr.some((part: string) => Str.includes(part)(file)),
  );

const expectedOf = (plan: Plan): { readonly key: string; readonly probe: boolean } => {
  const byMessage = Arr.join(["web", plan.type, firstLineOf(plan.message)], "\n");
  const app = pipe(
    plan.frames,
    Arr.findFirst(isApp),
    Option.filter(() => !Arr.contains(PLOVER_TYPES, plan.type)),
  );
  return {
    key: Option.match(app, {
      onNone: () => byMessage,
      onSome: ({ file, line }) => Arr.join(["web", plan.type, file, String(line)], "\n"),
    }),
    probe: pipe(
      plan.frames,
      Arr.some(({ file }: FramePlan) => Arr.contains(PROBE_SOURCES, file)),
    ),
  };
};

const occurrenceOf = (plan: Plan): Occurrence => ({
  id: "event#0",
  eventId: "event",
  time: SINGLE_UNIT,
  scriptName: "web",
  versionId: Option.none(),
  side: "browser",
  type: plan.type,
  message: plan.message,
  stacktrace: "",
  fingerprint: Option.none(),
});

const tracedOf = ({ file, line }: FramePlan): Traced => ({
  generated: {
    file: "https://a.dev/assets/index.js",
    line: SINGLE_UNIT,
    column: SINGLE_UNIT,
    name: "run",
  },
  original: Result.succeed({ file, line, column: SINGLE_UNIT, name: "run" }),
  mapId: Option.some("client\nbucket\nassets/index.js.map"),
});

const observedAt = (observations: readonly Observation[], checkpoint: string): unknown => {
  for (const entry of observations) {
    if (entry.checkpoint === checkpoint) {
      return entry.value;
    }
  }
  return { missingCheckpoint: checkpoint };
};

/** @hime5 cloudflare-logs.issues.analyse.test.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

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

/** @hime5 cloudflare-logs.issues.analyse.test.frame-arb */
const frameArb = record({
  file: constantFrom(...FILES),
  line: integer({ min: SINGLE_UNIT, max: MAX_LINE }),
});

/** @hime5 cloudflare-logs.issues.analyse.test.plan-arb */
const planArb = record({
  type: constantFrom(...TYPES),
  message: constantFrom(...MESSAGES),
  frames: array(frameArb, { minLength: LOWEST_ALLOWED, maxLength: MAX_FRAMES }),
});

oracleProperty({
  id: "cloudflare-logs.issues.analyse",
  owns: ["src/issues/analyse.ts#analyse"],
  law: {
    statement:
      "analyse keys a failure by its Worker, its type and the first line of its message when its type is one plover makes from a response or no traced frame is outside libs/plover and node_modules; otherwise by its Worker, its type, the file of the first such frame and the line of its statement, which is the line of the frame when the map has no source; and marks it a probe when a traced frame is in a source of the probe of plover, in the workspace of plover or in an app that installs plover from npm.",
    authority: "masseater/masseater.dev#2385, 6. 集計",
    limits:
      "Evaluated on generated traced frames in app, plover, node_modules and probe files, without sources in the maps.",
  },
  histories: { arbitrary: planArb, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: expectedOf,
  driver: (plan, observe) => {
    const analysed = analyse({}, occurrenceOf(plan), pipe(plan.frames, Arr.map(tracedOf)));
    observe("key", analysed.key);
    observe("probe", analysed.probe);
  },
  check: (_plan, observations, expected) =>
    combineVerdicts([
      checkField({
        observations,
        checkpoint: "key",
        law: "the key of the issue",
        expected: expected.key,
      }),
      checkField({
        observations,
        checkpoint: "probe",
        law: "a frame in the probe marks a probe",
        expected: expected.probe,
      }),
    ]),
});
