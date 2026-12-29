import { Schema } from "effect";
import { expect, test } from "vite-plus/test";

import {
  PiiString,
  SecretString,
  holdsSecret,
  redactBySchema,
  redactEncoded,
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
