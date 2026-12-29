import { Array as Arr, Schema, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { PiiString, SecretString, classified } from "#/data-class/index.ts";

import {
  accessPolicy,
  ownerAccess,
  publicAccess,
  signedInAccess,
  Principals,
  guarded,
} from "./access.ts";

/** @hime5 plover.access.test.anonymous */
const anonymous = Principals.cases.Anonymous.make({});

/** @hime5 plover.access.test.person */
const person = Principals.cases.Person.make({ user: "someone", email: "someone@example.com" });

/** @hime5 plover.access.test.owner */
const owner = Principals.cases.Owner.make({ via: "access" });

/** @hime5 plover.access.test.own-notes */
const ownNotes = accessPolicy(
  Schema.Struct({ email: Schema.String }),
  (principal, { email }) =>
    Principals.guards.Owner(principal) ||
    (Principals.guards.Person(principal) && principal.email === email),
);

test("each policy admits, asks to sign in, or refuses", () => {
  const verdicts = pipe(
    [anonymous, person, owner],
    Arr.map((principal) => ({
      public: publicAccess().verdict(principal, {}),
      authenticated: signedInAccess().verdict(principal, {}),
      owner: ownerAccess().verdict(principal, {}),
      ownNotes: ownNotes.verdict(principal, { email: "else@example.com" }),
    })),
  );

  expect(verdicts).toStrictEqual([
    {
      public: "allowed",
      authenticated: "unauthenticated",
      owner: "unauthenticated",
      ownNotes: "unauthenticated",
    },
    { public: "allowed", authenticated: "allowed", owner: "forbidden", ownNotes: "forbidden" },
    { public: "allowed", authenticated: "allowed", owner: "allowed", ownNotes: "allowed" },
  ]);
});

test("a declaration that sends a secret to the browser fails", () => {
  const declared = guarded(() => ({}));

  expect(() =>
    declared("Leaky", { access: ownerAccess(), success: Schema.Struct({ token: SecretString }) }),
  ).toThrow("sends a secret field in its success to the browser");
});

test("a declaration whose error holds a pii field that cannot read [REDACTED] fails", () => {
  const declared = guarded(() => ({}));
  const access = ownerAccess();
  const age = Schema.Finite.pipe(classified("pii"));

  expect(() => declared("Aged", { access, error: Schema.Struct({ age }) })).toThrow(
    "whose schema refuses the text [REDACTED]",
  );
  expect(() =>
    declared("Named", { access, error: Schema.Struct({ name: PiiString }) }),
  ).not.toThrow();
});
