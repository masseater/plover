import { Array as Arr, Schema } from "effect";
import { expect, expectTypeOf, test } from "vite-plus/test";

import { ownerAccess } from "#/access/index.ts";

import { commandService } from "./command.ts";
import type { DestructiveArgs } from "./command.ts";
import { Confirmation } from "./confirmation.ts";

/** @hime5 plover.command.test.unkeyed */
interface Unkeyed {
  readonly unkeyed: true;
}

/** @hime5 plover.command.test.fields */
const fields = { id: Schema.String };

/** @hime5 plover.command.test.make */
const make = commandService<Unkeyed>();

test("a command states whether it can be undone, and a destructive one takes a confirmation", () => {
  expectTypeOf<typeof fields>().not.toExtend<DestructiveArgs>();

  expect(() =>
    make({
      impact: "destructive",
      invalidates: () => [],
      access: ownerAccess(),
      args: { ...fields, confirmation: Confirmation },
    }),
  ).toThrow("commandService has no key");
});

/** @hime5 plover.command.test.named */
type Named = (key: string, options: Readonly<Record<string, unknown>>) => unknown;

const isNamed = (made: unknown): made is Named => typeof made === "function";

const declared = (options: Readonly<Record<string, unknown>>) => (): unknown => {
  const named: unknown = commandService<Unkeyed>();
  return isNamed(named) && named("Lasting", options);
};

test("a command that could outlast the 30 seconds a Worker gets after the browser leaves is not declared, a stream is", () => {
  const shared = { impact: "reversible", invalidates: Arr.empty, access: ownerAccess() };
  const minutes = { limits: { timeout: "2 minutes" } };

  expect(declared({ ...shared, ...minutes })).toThrow("a timeout over 30 seconds");
  expect(declared({ ...shared, limits: { timeout: "30 seconds" } })).not.toThrow();
  expect(declared({ ...shared, ...minutes, stream: true })).not.toThrow();
});
