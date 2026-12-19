import {
  Array as Arr,
  Effect,
  Option,
  Random,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";

/**
 * @hime5 plover.harness.json-samples.json-schema
 * @internal
 */
export type JsonSchema = Readonly<Record<string, unknown>>;

/** @hime5 plover.harness.json-samples.long-text */
const LONG_TEXT = 4096;

/** @hime5 plover.harness.json-samples.edge-strings */
const EDGE_STRINGS = [
  "",
  "a",
  "𠮷野家👨‍👩‍👧",
  "\u202Eevil",
  '<img src=x onerror="alert(1)">',
  "' OR 1=1 --",
  pipe("あ", Str.repeat(LONG_TEXT)),
] as const;

/** @hime5 plover.harness.json-samples.zero */
const ZERO = 0;

/** @hime5 plover.harness.json-samples.minus-one */
const MINUS_ONE = -1;

/** @hime5 plover.harness.json-samples.half */
const HALF = 0.5;

/** @hime5 plover.harness.json-samples.edge-integers */
const EDGE_INTEGERS = [ZERO, MINUS_ONE, Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER] as const;

/** @hime5 plover.harness.json-samples.edge-numbers */
const EDGE_NUMBERS = [...EDGE_INTEGERS, HALF, Number.EPSILON] as const;

/** @hime5 plover.harness.json-samples.deepest */
const DEEPEST = 4;

/** @hime5 plover.harness.json-samples.ref-prefix */
const REF_PREFIX = "#/$defs/";

/** @hime5 plover.harness.json-samples.unknown-value */
const UNKNOWN_VALUE = {};

const asSchema = Schema.decodeUnknownOption(Schema.Record(Schema.String, Schema.Unknown));

/** @hime5 plover.harness.json-samples.context */
interface Context {
  readonly definitions: Readonly<Record<string, JsonSchema>>;
  readonly depth: number;
  readonly sample: (schema: JsonSchema, context: Context) => Effect.Effect<unknown>;
}

const fieldOf = (schema: JsonSchema, name: string): Option.Option<unknown> =>
  Option.fromUndefinedOr(schema[name]);

const schemaField = (schema: JsonSchema, name: string): Option.Option<JsonSchema> =>
  pipe(fieldOf(schema, name), Option.flatMap(asSchema));

const listField = (schema: JsonSchema, name: string): Option.Option<readonly unknown[]> =>
  pipe(
    fieldOf(schema, name),
    Option.filter((value): value is readonly unknown[] => Arr.isArray(value)),
  );

/** @hime5 plover.harness.json-samples.step */
const STEP = 1;

const deeper = (context: Context): Context => ({ ...context, depth: context.depth + STEP });

const nested = (value: unknown, context: Context): Effect.Effect<unknown> =>
  Option.match(asSchema(value), {
    onNone: () => Effect.succeed(UNKNOWN_VALUE),
    onSome: (schema) => context.sample(schema, deeper(context)),
  });

const resolved = (schema: JsonSchema, context: Context): JsonSchema =>
  pipe(
    fieldOf(schema, "$ref"),
    Option.filter(Str.isString),
    Option.flatMap((ref) => Rec.get(context.definitions, pipe(ref, Str.slice(REF_PREFIX.length)))),
    Option.getOrElse(() => schema),
  );

const chosen = (values: readonly unknown[]): Effect.Effect<unknown> =>
  Random.choice(values).pipe(Effect.orElseSucceed(() => UNKNOWN_VALUE));

const objectSample = (schema: JsonSchema, context: Context): Effect.Effect<unknown> =>
  pipe(
    schemaField(schema, "properties"),
    Option.getOrElse((): JsonSchema => ({})),
    Rec.toEntries,
    (entries) =>
      Effect.forEach(
        entries,
        ([name, property]) =>
          nested(property, context).pipe(Effect.map((value) => [name, value] as const)),
        { concurrency: 1 },
      ),
    Effect.map(Rec.fromEntries),
  );

const arraySample = (schema: JsonSchema, context: Context): Effect.Effect<unknown> =>
  Random.nextBoolean.pipe(
    Effect.flatMap((empty): Effect.Effect<readonly unknown[]> => {
      if (empty) {
        return Effect.succeed([]);
      }
      return nested(fieldOf(schema, "items").pipe(Option.getOrUndefined), context).pipe(
        Effect.map(Arr.of),
      );
    }),
  );

/** @hime5 plover.harness.json-samples.typed */
const TYPED: Readonly<
  Record<string, (schema: JsonSchema, context: Context) => Effect.Effect<unknown>>
> = {
  object: objectSample,
  array: arraySample,
  string: () => chosen(EDGE_STRINGS),
  integer: () => chosen(EDGE_INTEGERS),
  number: () => chosen(EDGE_NUMBERS),
  boolean: () => Random.nextBoolean,
};

const typedSample = (schema: JsonSchema, context: Context): Effect.Effect<unknown> =>
  pipe(
    fieldOf(schema, "type"),
    Option.filter(Str.isString),
    Option.flatMap((type) => Rec.get(TYPED, type)),
    Option.match({
      onNone: () => Effect.succeed(UNKNOWN_VALUE),
      onSome: (sample) => sample(schema, context),
    }),
  );

const branchSample = (
  schema: JsonSchema,
  context: Context,
): Option.Option<Effect.Effect<unknown>> =>
  pipe(
    listField(schema, "anyOf"),
    Option.orElse(() => listField(schema, "oneOf")),
    Option.map((branches) =>
      chosen(branches).pipe(Effect.flatMap((branch) => nested(branch, context))),
    ),
  );

const sampleOf = (given: JsonSchema, context: Context): Effect.Effect<unknown> => {
  if (context.depth > DEEPEST) {
    return Effect.succeed(UNKNOWN_VALUE);
  }
  const schema = resolved(given, context);
  return pipe(
    listField(schema, "enum"),
    Option.map(chosen),
    Option.orElse(() => pipe(fieldOf(schema, "const"), Option.map(Effect.succeed))),
    Option.orElse(() => branchSample(schema, context)),
    Option.getOrElse(() => typedSample(schema, context)),
  );
};

const definitionsOf = (schema: JsonSchema): Readonly<Record<string, JsonSchema>> =>
  pipe(
    schemaField(schema, "$defs"),
    Option.getOrElse((): JsonSchema => ({})),
    Rec.toEntries,
    Arr.flatMap(([name, value]) =>
      pipe(
        asSchema(value),
        Option.map((found) => [name, found] as const),
        Option.toArray,
      ),
    ),
    Rec.fromEntries,
  );

/** @internal */
export const jsonSampleOf = (schema: JsonSchema): Effect.Effect<unknown> =>
  sampleOf(schema, {
    definitions: definitionsOf(schema),
    depth: 0,
    sample: sampleOf,
  });
