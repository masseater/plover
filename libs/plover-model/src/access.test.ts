import { Array as Arr, Schema, pipe } from "effect";
import { expect, expectTypeOf, test } from "vite-plus/test";

import {
  accessPolicy,
  ownerAccess,
  publicAccess,
  signedInAccess,
  Principals,
  guarded,
} from "./access.ts";
import { commandService } from "./command.ts";
import { SecretString } from "./data-class.ts";
import { queryService } from "./query.ts";
import type { ItemsBound } from "./query.ts";

/** @hime5 plover.access.test.unkeyed */
interface Unkeyed {
  readonly unkeyed: unique symbol;
}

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

/** @hime5 plover.access.test.no-stale */
const NO_STALE = 0;

/** @hime5 plover.access.test.query */
const query = queryService<Unkeyed>();

/** @hime5 plover.access.test.command */
const command = commandService<Unkeyed>();

type QueryOptions = Parameters<typeof query>[typeof FIRST];

type CommandOptions = Parameters<typeof command>[typeof FIRST];

/** @hime5 plover.access.test.first */
const FIRST = 0;

test("a query and a command must declare who may call them", () => {
  expectTypeOf<QueryOptions>().toHaveProperty("access");
  expectTypeOf<{
    success: typeof Schema.String;
    staleTime: typeof NO_STALE;
  }>().not.toExtend<QueryOptions>();
  expectTypeOf<CommandOptions>().toHaveProperty("access");
});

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

test("a list query must bound its items, and a declaration that sends a secret to the browser fails", () => {
  const declared = guarded(() => ({}));

  expectTypeOf<ItemsBound<Schema.$Array<typeof Schema.String>>>().toEqualTypeOf<{
    readonly maxItems: number;
  }>();
  expectTypeOf<ItemsBound<typeof Schema.String>>().toEqualTypeOf<{ readonly maxItems?: never }>();

  expect(() =>
    declared("Leaky", { access: ownerAccess(), success: Schema.Struct({ token: SecretString }) }),
  ).toThrow("sends a secret field in its success to the browser");
});
