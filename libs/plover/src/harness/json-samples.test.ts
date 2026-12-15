import { Effect, Random, Schema } from "effect";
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
