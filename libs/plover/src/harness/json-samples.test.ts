import { Array as Arr, Effect, Random, Schema, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { jsonSampleOf } from "./json-samples.ts";

/** @hime5 plover.harness.json-samples.test.seed */
const SEED = 7;

/** @hime5 plover.harness.json-samples.test.item */
const Item = Schema.Struct({ id: Schema.String, done: Schema.Boolean }).annotate({
  identifier: "Item",
});

/** @hime5 plover.harness.json-samples.test.args */
const Args = Schema.Struct({ items: Schema.Array(Item), kind: Schema.Literals(["a", "b"]) });

/** @hime5 plover.harness.json-samples.test.document */
const document = Schema.toJsonSchemaDocument(Args);

/** @hime5 plover.harness.json-samples.test.schema */
const schema = { ...document.schema, $defs: document.definitions };

/** @hime5 plover.harness.json-samples.test.shape */
const Shape = Schema.Struct({
  items: Schema.Array(Schema.Struct({ id: Schema.String, done: Schema.Boolean })),
  kind: Schema.Literals(["a", "b"]),
});

test("the same seed gives the same arguments, shaped by the service's JSON schema", () =>
  Effect.gen(function* sampled() {
    const first = yield* jsonSampleOf(schema).pipe(Random.withSeed(SEED));
    const second = yield* jsonSampleOf(schema).pipe(Random.withSeed(SEED));

    expect({ same: first, shaped: Schema.is(Shape)(first) }).toStrictEqual({
      same: second,
      shaped: true,
    });
  }).pipe(Effect.runPromise));

/** @hime5 plover.harness.json-samples.test.query-args */
const QueryArgs = Schema.Struct({
  from: Schema.String,
  to: Schema.String,
  cursor: Schema.String,
  account: Schema.String,
  category: Schema.String,
});

/** @hime5 plover.harness.json-samples.test.seeds */
const SEEDS = 64;

/** @hime5 plover.harness.json-samples.test.uri-limit */
const URI_LIMIT = 65_534;

const encodeArgs = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));

const urlLengthOf = (args: string): number => {
  const url = new URL("http://localhost/_api/ReadTransactions");
  url.searchParams.set("args", args);
  return url.href.length;
};

test("arguments of a query with many text fields fit the URL that workerd accepts", () =>
  Effect.gen(function* sampled() {
    const queried = Schema.toJsonSchemaDocument(QueryArgs).schema;
    const lengths = yield* Effect.forEach(
      Arr.makeBy(SEEDS, (seed) => seed),
      (seed) =>
        jsonSampleOf(queried).pipe(
          Effect.flatMap(encodeArgs),
          Effect.map(urlLengthOf),
          Random.withSeed(seed),
        ),
      { concurrency: 1 },
    );

    expect(
      pipe(
        lengths,
        Arr.filter((length) => length >= URI_LIMIT),
      ),
    ).toStrictEqual([]);
  }).pipe(Effect.runPromise));
