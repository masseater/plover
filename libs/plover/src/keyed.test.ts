import { Schema } from "effect";
import { expect, test } from "vite-plus/test";

import { Access } from "./access.ts";
import { Command } from "./command.ts";
import { Query } from "./query.ts";

/** @hime5 plover.keyed.test.unkeyed */
interface Unkeyed {
  readonly unkeyed: unique symbol;
}

test("a query made outside a class declaration has no key to derive and says how to declare it", () => {
  const make = Query.Service<Unkeyed>();

  expect(() => make({ access: Access.public, success: Schema.String, staleTime: 0 })).toThrow(
    /Query\.Service has no key[\s\S]*plover's Vite plugin/u,
  );
});

test("a command made outside a class declaration says the same", () => {
  const make = Command.Service<Unkeyed>();

  expect(() =>
    make({
      impact: "reversible",
      invalidates: () => [],
      access: Access.public,
      success: Schema.String,
    }),
  ).toThrow("Command.Service has no key");
});
