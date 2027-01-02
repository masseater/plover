import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Struct } from "effect";
import { constantFrom } from "fast-check";

import { withOtelEnv } from "./lapse-config.ts";

/** @hime5 workers-otel.test.lapse.runs */
const RUNS = 100;

/** @hime5 workers-otel.test.lapse.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 workers-otel.test.lapse.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 workers-otel.test.lapse.authority */
const AUTHORITY = "libs/workers-otel/AGENTS.md and masseater/masseater.dev#2281 Section 4";

/** @hime5 workers-otel.test.lapse.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

/** @hime5 workers-otel.test.lapse.command */
const COMMAND = "vp test run";

/** @hime5 workers-otel.test.lapse.commands */
const COMMANDS: readonly string[] = ["vp pack", COMMAND];

/** @hime5 workers-otel.test.lapse.uncached */
const UNCACHED = { command: COMMAND, cache: false };

/** @hime5 workers-otel.test.lapse.task-cases */
const TASK_CASES = {
  text: {
    given: { test: COMMAND },
    expected: { test: { command: COMMAND, cache: { untrackedEnv: ["OTEL_*"] } } },
  },
  list: {
    given: { test: COMMANDS },
    expected: { test: { command: COMMANDS, cache: { untrackedEnv: ["OTEL_*"] } } },
  },
  bare: {
    given: { test: { command: COMMAND } },
    expected: { test: { command: COMMAND, cache: { untrackedEnv: ["OTEL_*"] } } },
  },
  cached: {
    given: { test: { command: COMMAND, cache: { input: ["src/**"], untrackedEnv: ["CI"] } } },
    expected: {
      test: { command: COMMAND, cache: { input: ["src/**"], untrackedEnv: ["CI", "OTEL_*"] } },
    },
  },
  uncached: { given: { test: UNCACHED }, expected: { test: UNCACHED } },
  missing: { given: {}, expected: {} },
};

/** @hime5 workers-otel.lapse-test.task-kinds */
const TASK_KINDS = Struct.keys(TASK_CASES);

/** @hime5 workers-otel.test.lapse.case-arb */
const caseArb = constantFrom(...TASK_KINDS);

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

oracleProperty({
  id: "workers-otel.lapse.otel-env",
  owns: ["src/lapse/lapse-config.ts#withOtelEnv"],
  law: {
    statement:
      "withOtelEnv adds OTEL_* to the untrackedEnv of a cached test task in any form Vite Task accepts, leaves an uncached or missing test task as it is, and preserves the rest of the config.",
    authority: AUTHORITY,
    limits: "Pure configuration transformation for Vite Task.",
  },
  histories: {
    arbitrary: caseArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (task) => ({
    name: "root",
    run: { remoteCache: "x", tasks: { build: "vp build", ...TASK_CASES[task].expected } },
  }),
  driver: (task, observe) => {
    const config = withOtelEnv({
      name: "root",
      run: { remoteCache: "x", tasks: { build: "vp build", ...TASK_CASES[task].given } },
    });
    observe("summary", config);
  },
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "summary",
      law: "OTEL env wiring matches specification",
      expected,
    }),
});
