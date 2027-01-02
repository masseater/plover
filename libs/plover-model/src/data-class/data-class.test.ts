import { DateTime, Effect, Option, Schema } from "effect";
import { expect, test } from "vite-plus/test";

import {
  PiiString,
  SecretString,
  classified,
  dataClassesOf,
  holdsSecret,
  redactBySchema,
  redactEncoded,
  unredactable,
} from "./data-class.ts";

/** @hime5 plover.data-class.test.person */
const Person = Schema.Struct({
  name: Schema.String,
  email: PiiString,
  tags: Schema.Array(Schema.Struct({ label: Schema.String, note: PiiString })),
});

const taggedError = Schema.TaggedError;

class Taken extends taggedError<Taken, { readonly brand: unique symbol }>()(
  "Taken",
  { email: PiiString },
  { identifier: "Taken" },
) {}

test("pii fields become [REDACTED] wherever they sit, in the value and in its JSON form", () => {
  const value = { name: "Ann", email: "ann@example.com", tags: [{ label: "a", note: "n" }] };
  const redacted = { name: "Ann", email: "[REDACTED]", tags: [{ label: "a", note: "[REDACTED]" }] };

  expect(redactBySchema(Person)(value)).toStrictEqual(redacted);
  expect(redactEncoded(Person)(value)).toStrictEqual(redacted);
  expect(redactEncoded(Taken)({ _tag: "Taken", email: "ann@example.com" })).toStrictEqual({
    _tag: "Taken",
    email: "[REDACTED]",
  });
});

test("a schema holds a secret when any field inside it is classified secret", () => {
  const listed = Schema.Array(Schema.Union([Schema.String, SecretString]));

  expect(holdsSecret(Schema.Struct({ token: SecretString }))).toBe(true);
  expect(holdsSecret(listed)).toBe(true);
  expect(holdsSecret(Person)).toBe(false);
});

/** @hime5 plover.data-class.test.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 plover.data-class.test.filled */
const filled = Schema.isMinLength(SINGLE_UNIT);

/** @hime5 plover.data-class.test.age */
const Age = Schema.Finite.pipe(classified("pii"));

/** @hime5 plover.data-class.test.shapes */
const Shapes = Schema.Struct({
  checked: PiiString.check(filled),
  named: Schema.Record(Schema.String, PiiString),
  maybe: Schema.Option(PiiString),
  either: Schema.Union([Schema.String, PiiString]),
  born: Schema.DateTimeUtcFromString.pipe(classified("pii")),
  at: Schema.DateTimeUtcFromString,
});

/** @hime5 plover.data-class.test.shaped */
const shaped = {
  checked: "ann",
  named: { first: "ann" },
  maybe: Option.some("ann"),
  either: "ann",
  born: DateTime.makeUnsafe("2000-01-01T00:00:00.000Z"),
  at: DateTime.makeUnsafe("2026-01-01T00:00:00.000Z"),
};

test("a checked field, a record, an Option, a union and a transformed field are redacted too", () =>
  Effect.gen(function* shapes() {
    const encoded = yield* Schema.encodeEffect(Schema.toCodecJson(Shapes))(shaped);
    const hidden = {
      checked: "[REDACTED]",
      named: { first: "[REDACTED]" },
      either: "[REDACTED]",
      born: "[REDACTED]",
    };

    expect(redactBySchema(Shapes)(shaped)).toStrictEqual({
      ...hidden,
      maybe: "[REDACTED]",
      at: shaped.at,
    });
    expect(redactEncoded(Shapes)(encoded)).toStrictEqual({
      ...hidden,
      maybe: { _tag: "Some", value: "[REDACTED]" },
      at: "2026-01-01T00:00:00.000Z",
    });
  }).pipe(Effect.runPromise));

test("a secret behind a check, a record or a transformation is still found", () => {
  const checked = SecretString.check(filled);
  const reclassified = checked.pipe(classified("internal"));

  expect(holdsSecret(checked)).toBe(true);
  expect(holdsSecret(Schema.Record(Schema.String, SecretString))).toBe(true);
  expect(holdsSecret(Schema.Option(checked))).toBe(true);
  expect(dataClassesOf(reclassified)).toStrictEqual(["internal"]);
});

test("a hidden field whose schema refuses the text [REDACTED] cannot be redacted", () => {
  const short = PiiString.check(Schema.isMaxLength(SINGLE_UNIT));

  expect(unredactable(Person)).toBe(false);
  expect(unredactable(Schema.Struct({ age: Age }))).toBe(true);
  expect(unredactable(short)).toBe(true);
});

test("a hidden item is redacted before, inside and after the repeated part of a tuple", () => {
  const Lined = Schema.TupleWithRest(Schema.Tuple([Schema.String]), [Schema.String, PiiString]);
  const Counted = Schema.TupleWithRest(Schema.Tuple([PiiString]), [PiiString, Schema.String]);

  expect(redactBySchema(Lined)(["a", "b", "c", "ann"])).toStrictEqual([
    "a",
    "b",
    "c",
    "[REDACTED]",
  ]);
  expect(redactBySchema(Lined)(["a", "ann"])).toStrictEqual(["a", "[REDACTED]"]);
  expect(redactBySchema(Counted)(["ann", "bob", "c"])).toStrictEqual([
    "[REDACTED]",
    "[REDACTED]",
    "c",
  ]);
});

test("a hidden field that the JSON form no longer marks hides the whole value around it", () => {
  const inText = Schema.Struct({
    kept: Schema.String,
    held: Schema.fromJsonString(Schema.Struct({ email: PiiString })),
  });
  const renamed = Schema.Struct({ name: Schema.Trim.pipe(classified("pii")) }).pipe(
    Schema.encodeKeys({ name: "called" }),
  );
  const marked = Schema.Struct({ name: PiiString }).pipe(Schema.encodeKeys({ name: "called" }));

  expect(redactEncoded(inText)({ kept: "a", held: '{"email":"ann"}' })).toStrictEqual({
    kept: "a",
    held: "[REDACTED]",
  });
  expect(redactEncoded(renamed)({ called: "ann" })).toBe("[REDACTED]");
  expect(redactEncoded(marked)({ called: "ann" })).toStrictEqual({ called: "[REDACTED]" });
  expect([unredactable(inText), unredactable(renamed), unredactable(marked)]).toStrictEqual([
    true,
    true,
    false,
  ]);
});
