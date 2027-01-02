import { Array as Arr, Effect, Predicate, Random, Record as Rec, Schema, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { jsonSamplesOf } from "./json-samples.ts";

/** @hime5 plover.harness.json-samples.test.seed */
const SEED = 7;

/** @hime5 plover.harness.json-samples.test.count */
const COUNT = 50;

/** @hime5 plover.harness.json-samples.test.longest */
const LONGEST = 20;

/** @hime5 plover.harness.json-samples.test.todo */
const Todo = Schema.Struct({ id: Schema.String.check(Schema.isUUID()), done: Schema.Boolean });

/** @hime5 plover.harness.json-samples.test.args */
const Args = Schema.Struct({
  items: Schema.Array(Todo.annotate({ identifier: "Item" })),
  kind: Schema.Literals(["brief", "full"]),
  title: Schema.NonEmptyString.check(Schema.isMaxCodePoints(LONGEST)),
  page: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 9 })),
  note: Schema.String,
});

const isArgs = Schema.is(Args);

/** @hime5 plover.harness.json-samples.test.document */
const document = Schema.toJsonSchemaDocument(Args);

/** @hime5 plover.harness.json-samples.test.samples */
const samples = jsonSamplesOf({ ...document.schema, $defs: document.definitions }, COUNT).pipe(
  Random.withSeed(SEED),
);

test("the same seed gives the same arguments, and every one keeps the limits of the service", () =>
  Effect.gen(function* sampled() {
    const first = yield* samples;
    const second = yield* samples;

    expect(second).toStrictEqual(first);
    expect(first).toHaveLength(COUNT);
    expect(pipe(first, Arr.every(isArgs))).toBe(true);
  }).pipe(Effect.runPromise));

test("texts without a limit are also tried empty and with markup", () =>
  Effect.gen(function* extremes() {
    const tried = yield* samples;
    const notes = pipe(
      tried,
      Arr.filter(isArgs),
      Arr.map(({ note }) => note),
    );

    expect(notes).toContain("");
    expect(notes).toContain('<img src=x onerror="alert(1)">');
  }).pipe(Effect.runPromise));

/** @hime5 plover.harness.json-samples.test.no-args */
const NoArgs = Schema.Struct({});

test("a service without arguments is asked with an object", () =>
  Effect.gen(function* asked() {
    const { schema } = Schema.toJsonSchemaDocument(NoArgs);
    const empty = yield* jsonSamplesOf(schema, COUNT);

    expect(empty).toHaveLength(COUNT);
    expect(pipe(empty, Arr.every(Predicate.isObject))).toBe(true);
  }).pipe(Effect.runPromise));

test("no argument is made up that the service does not declare", () =>
  Effect.gen(function* declared() {
    const made = yield* samples;
    const names = pipe(made, Arr.filter(isArgs), Arr.flatMap(Rec.keys), Arr.dedupe);

    expect(names).toStrictEqual(Rec.keys(Args.fields));
  }).pipe(Effect.runPromise));
