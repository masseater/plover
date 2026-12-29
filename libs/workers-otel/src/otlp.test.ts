import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { Array as Arr, pipe } from "effect";
import { array, boolean, integer, record, string } from "fast-check";

import { flatten } from "./otlp.ts";

/** @hime5 workers-otel.test.otlp.runs */
const RUNS = 100;

/** @hime5 workers-otel.test.otlp.fixed-seed */
const FIXED_SEED = 1;

/** @hime5 workers-otel.test.otlp.attributes-arb */
const attributesArb = record({
  words: array(string()),
  held: record({ flag: boolean(), text: string() }),
  count: integer(),
});

oracleProperty({
  id: "workers-otel.otlp.flatten",
  owns: ["src/otlp.ts#flatten"],
  law: {
    statement:
      "flatten reads every attribute as the plain value it stands for: a list as an array, a record as an object, and an int64 written as text as a number.",
    authority: "OpenTelemetry protocol, AnyValue",
    limits: "Attributes in OTLP JSON with inline keys.",
  },
  histories: { arbitrary: attributesArb, runs: RUNS, fixedSeeds: [FIXED_SEED] },
  model: (plan) => plan,
  driver: ({ words, held, count }, observe) => {
    const list = pipe(
      words,
      Arr.map((stringValue) => ({ stringValue })),
    );
    const pairs = [
      { key: "flag", value: { boolValue: held.flag } },
      { key: "text", value: { stringValue: held.text } },
    ];
    const read = flatten([
      { key: "words", value: { arrayValue: { values: list } } },
      { key: "held", value: { kvlistValue: { values: pairs } } },
      { key: "count", value: { intValue: String(count) } },
    ]);
    observe("read", read);
  },
  check: (_plan, reads, expected) => {
    const values = pipe(
      reads,
      Arr.map(({ value }) => value),
    );
    return differs("read", "attributes are read as plain values", values, [expected]) ?? pass;
  },
});
