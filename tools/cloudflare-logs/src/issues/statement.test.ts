import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import { array, constantFrom, nat, record } from "fast-check";

import { programOf, statementLine } from "./statement.ts";

/** @hime5 cloudflare-logs.issues.statement.test.runs */
const RUNS = 100;

/** @hime5 cloudflare-logs.issues.statement.test.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 cloudflare-logs.issues.statement.test.place-step */
const PLACE_STEP = 1;

/** @hime5 cloudflare-logs.issues.statement.test.max-blocks */
const MAX_BLOCKS = 4;

/** @hime5 cloudflare-logs.issues.statement.test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 cloudflare-logs.issues.statement.test.authority */
const AUTHORITY = "masseater/masseater.dev#2385, 6. 集計";

/** @hime5 cloudflare-logs.issues.statement.test.kind */
type Kind = "block" | "expression" | "generator" | "module";

/** @hime5 cloudflare-logs.issues.statement.test.kinds */
const KINDS: readonly Kind[] = ["block", "expression", "generator", "module"];

/** @hime5 cloudflare-logs.issues.statement.test.target */
interface Target {
  readonly line: number;
  readonly needle: string;
  readonly statement: number;
}

/** @hime5 cloudflare-logs.issues.statement.test.block */
interface Block {
  readonly lines: readonly string[];
  readonly targets: readonly Target[];
}

const blockOf = (kind: Kind, index: number): Block => {
  const blocks: Readonly<Record<Kind, Block>> = {
    block: {
      lines: [
        `export const tagOf${index} = (todo: Todo): string => {`,
        `  const name${index} = "日本語";`,
        `  return todo.meta!.tag.name + name${index};`,
        "};",
      ],
      targets: [
        { line: 2, needle: "return", statement: 2 },
        { line: 2, needle: "meta!", statement: 2 },
        { line: 2, needle: "tag.name", statement: 2 },
      ],
    },
    expression: {
      lines: [
        `export const first${index} = (items: readonly Item[]) =>`,
        "  items",
        "    .filter((item) => item.ok)[0]",
        "    .name;",
      ],
      targets: [
        { line: 1, needle: "items", statement: 1 },
        { line: 2, needle: ".filter", statement: 1 },
        { line: 3, needle: ".name", statement: 1 },
      ],
    },
    generator: {
      lines: [
        `export const run${index} = Effect.gen(function* () {`,
        "  const a = yield* first;",
        "  const b = a.value.x;",
        "  yield* Effect.log(b);",
        "  return b.y.z;",
        "});",
      ],
      targets: [
        { line: 2, needle: "a.value", statement: 2 },
        { line: 4, needle: "b.y.z", statement: 4 },
      ],
    },
    module: {
      lines: [`export const deep${index} = config.value`, "  .deep;"],
      targets: [{ line: 1, needle: ".deep", statement: 0 }],
    },
  };
  return blocks[kind];
};

/** @hime5 cloudflare-logs.issues.statement.test.part */
interface Part {
  readonly kind: Kind;
  readonly pick: number;
}

/** @hime5 cloudflare-logs.issues.statement.test.place */
interface Place {
  readonly line: number;
  readonly column: number;
}

/** @hime5 cloudflare-logs.issues.statement.test.built */
interface Built {
  readonly source: string;
  readonly places: readonly Place[];
  readonly statements: readonly number[];
}

/** @hime5 cloudflare-logs.issues.statement.test.start */
const START = 0;

/** @hime5 cloudflare-logs.issues.statement.test.no-target */
const NO_TARGET: Target = { line: START, needle: "", statement: START };

const placeIn = (block: Block, pick: number, start: number): readonly [Place, number] => {
  const target = Option.getOrElse(
    Arr.get(block.targets, pick % Arr.length(block.targets)),
    () => NO_TARGET,
  );
  const text = Option.getOrElse(Arr.get(block.lines, target.line), () => "");
  const column = Option.getOrElse(Str.indexOf(target.needle)(text), () => START);
  return [
    { line: start + target.line + PLACE_STEP, column: column + PLACE_STEP },
    start + target.statement + PLACE_STEP,
  ];
};

/** @hime5 cloudflare-logs.issues.statement.test.part-block */
interface PartBlock {
  readonly part: Part;
  readonly block: Block;
}

const build = (parts: readonly Part[]): Built => {
  const pairs = pipe(
    parts,
    Arr.map((part: Part, index): PartBlock => ({ part, block: blockOf(part.kind, index) })),
  );
  const starts = Arr.scan(
    pairs,
    START,
    (start, { block }: PartBlock) => start + Arr.length(block.lines),
  );
  const placed = Arr.zipWith(pairs, starts, ({ part, block }: PartBlock, start: number) =>
    placeIn(block, part.pick, start),
  );
  return {
    source: pipe(
      pairs,
      Arr.flatMap(({ block }: PartBlock) => block.lines),
      Arr.join("\n"),
    ),
    places: pipe(
      placed,
      Arr.map(([place]) => place),
    ),
    statements: pipe(
      placed,
      Arr.map(([, statement]) => statement),
    ),
  };
};

const observedAt = (observations: readonly Observation[], checkpoint: string): unknown => {
  for (const entry of observations) {
    if (entry.checkpoint === checkpoint) {
      return entry.value;
    }
  }
  return { missingCheckpoint: checkpoint };
};

/** @hime5 cloudflare-logs.issues.statement.test.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

const checkField = ({ observations, checkpoint, law, expected }: FieldCheck): Verdict =>
  differs(checkpoint, law, observedAt(observations, checkpoint), expected) ?? pass;

/** @hime5 cloudflare-logs.issues.statement.test.no-line */
const NO_LINE = "no line";

const lineOrNone = (line: Option.Option<number>): number | string =>
  Option.getOrElse(line, () => NO_LINE);

/** @hime5 cloudflare-logs.issues.statement.test.parts-arb */
const partsArb = array(record({ kind: constantFrom(...KINDS), pick: nat() }), {
  minLength: SINGLE_UNIT,
  maxLength: MAX_BLOCKS,
});

oracleProperty({
  id: "cloudflare-logs.issues.statement-line",
  owns: ["src/issues/statement.ts#statementLine", "src/issues/statement.ts#programOf"],
  law: {
    statement:
      "statementLine gives the first line of the innermost statement around a place inside the innermost function around it, the start of the body of an arrow function whose body is an expression, and the statement of the module outside any function, so the different columns and lines that V8, SpiderMonkey and JavaScriptCore point at in one statement give one line while two statements of one generator stay apart.",
    authority: AUTHORITY,
    limits:
      "Evaluated on generated TypeScript modules built from blocks with a one-line return, a multi-line expression body, a generator and a top-level statement, with Japanese text before the places.",
  },
  histories: { arbitrary: partsArb, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: (parts) => build(parts).statements,
  driver: (parts, observe) => {
    const built = build(parts);
    return Effect.runPromise(
      programOf("src/todo.ts", built.source).pipe(
        Effect.map((program) =>
          pipe(
            built.places,
            Arr.map((place: Place) =>
              lineOrNone(
                program.pipe(Option.flatMap((found) => statementLine(found, built.source, place))),
              ),
            ),
          ),
        ),
        Effect.flatMap((lines) =>
          Effect.sync(() => {
            observe("lines", lines);
          }),
        ),
      ),
    );
  },
  check: (_parts, observations, expected) =>
    checkField({
      observations,
      checkpoint: "lines",
      law: "each place gives the line its statement starts at",
      expected,
    }),
});
