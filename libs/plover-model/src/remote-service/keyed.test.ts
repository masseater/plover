import { Schema } from "effect";
import { expect, test } from "vite-plus/test";

import { publicAccess } from "#/access/index.ts";

import { commandService } from "./command.ts";
import { queryService } from "./query.ts";

/** @hime5 plover.keyed.test.unkeyed */
interface Unkeyed {
  readonly unkeyed: unique symbol;
}

test("a query made outside a class declaration has no key to derive and says how to declare it", () => {
  const make = queryService<Unkeyed>();

  expect(() => make({ access: publicAccess(), success: Schema.String, staleTime: 0 })).toThrow(
    /queryService has no key[\s\S]*plover's Vite plugin/u,
  );
});

test("a command made outside a class declaration says the same", () => {
  const make = commandService<Unkeyed>();

  expect(() =>
    make({
      impact: "reversible",
      optimistic: false,
      notice: { success: "none" },
      invalidates: () => [],
      access: publicAccess(),
      success: Schema.String,
    }),
  ).toThrow("commandService has no key");
});
