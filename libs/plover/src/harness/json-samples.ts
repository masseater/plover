import {
  Arbitrary,
  Array as Arr,
  Effect,
  Option,
  Predicate,
  Random,
  Record as Rec,
  Schema,
  SchemaRepresentation,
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

/** @hime5 plover.harness.json-samples.edge-numbers */
const EDGE_NUMBERS = [
  ZERO,
  MINUS_ONE,
  HALF,
  Number.MAX_SAFE_INTEGER,
  Number.MIN_SAFE_INTEGER,
  Number.EPSILON,
] as const;

/** @hime5 plover.harness.json-samples.accepts */
type Accepts = (value: unknown) => boolean;

const isObject = Schema.is(Schema.Record(Schema.String, Schema.Unknown));

/** @hime5 plover.harness.json-samples.definitions */
const Definitions = Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Unknown));

const definitionsOf = (given: JsonSchema): typeof Definitions.Type =>
  pipe(
    Schema.decodeUnknownOption(Definitions)(given["$defs"]),
    Option.getOrElse(() => ({})),
  );

const withoutExtras = (schema: JsonSchema): JsonSchema => {
  if (Rec.has(schema, "not")) {
    return { type: "object" };
  }
  if (Rec.has(schema, "properties")) {
    return { ...schema, additionalProperties: false };
  }
  return schema;
};

const schemaOf = (given: JsonSchema): Schema.Top =>
  SchemaRepresentation.fromJsonSchemaDocument(
    { dialect: "draft-2020-12", schema: given, definitions: definitionsOf(given) },
    { patterns: "apply", onEnter: withoutExtras },
  );

const edgeOr =
  (value: unknown, accepts: Accepts) =>
  (edges: readonly unknown[]): Effect.Effect<unknown> =>
    Random.choice([value, ...edges]).pipe(
      Effect.map((edge) => {
        if (accepts(edge)) {
          return edge;
        }
        return value;
      }),
      Effect.orElseSucceed(() => value),
    );

/** @hime5 plover.harness.json-samples.edged-by */
type EdgedBy = (value: unknown, accepts: Accepts) => Effect.Effect<unknown>;

const edgedList = (
  values: readonly unknown[],
  accepts: Accepts,
  edgedBy: EdgedBy,
): Effect.Effect<readonly unknown[]> =>
  Effect.reduce(
    values,
    () => values,
    (list, value, index) =>
      edgedBy(value, (item) => accepts(list.with(index, item))).pipe(
        Effect.map((item) => list.with(index, item)),
      ),
  );

const edgedObject = (
  fields: JsonSchema,
  accepts: Accepts,
  edgedBy: EdgedBy,
): Effect.Effect<JsonSchema> =>
  Effect.reduce(
    Rec.toEntries(fields),
    () => fields,
    (object, [name, value]) =>
      edgedBy(value, (field) => accepts({ ...object, [name]: field })).pipe(
        Effect.map((field) => ({ ...object, [name]: field })),
      ),
  );

const edged = (value: unknown, accepts: Accepts): Effect.Effect<unknown> => {
  if (Predicate.isString(value)) {
    return edgeOr(value, accepts)(EDGE_STRINGS);
  }
  if (Predicate.isNumber(value)) {
    return edgeOr(value, accepts)(EDGE_NUMBERS);
  }
  if (Arr.isArray(value)) {
    return edgedList(value, accepts, edged);
  }
  if (isObject(value)) {
    return edgedObject(value, accepts, edged);
  }
  return Effect.succeed(value);
};

/** @internal */
export const jsonSamplesOf = (
  given: JsonSchema,
  count: number,
): Effect.Effect<readonly unknown[]> =>
  Effect.gen(function* samples() {
    const schema = schemaOf(given);
    const seed = yield* Random.nextInt;
    const plain = yield* Arbitrary.sampleEffect(Arbitrary.schema(schema), { count, seed });
    return yield* Effect.forEach(plain, (value) => edged(value, Schema.is(schema)), {
      concurrency: 1,
    });
  }).pipe(Effect.orDie);
