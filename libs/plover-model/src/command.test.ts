import { Schema } from "effect";
import { expect, expectTypeOf, test } from "vite-plus/test";

import { Access } from "./access.ts";
import { Command } from "./command.ts";
import type { DestructiveArgs } from "./command.ts";
import { Confirmation } from "./confirmation.ts";

/** @hime5 plover.command.test.unkeyed */
interface Unkeyed {
  readonly unkeyed: true;
}

/** @hime5 plover.command.test.fields */
const fields = { id: Schema.String };

/** @hime5 plover.command.test.make */
const make = Command.Service<Unkeyed>();

test("a command states whether it can be undone, and a destructive one takes a confirmation", () => {
  expectTypeOf<typeof fields>().not.toExtend<DestructiveArgs>();

  expect(() =>
    make({
      impact: "destructive",
      invalidates: () => [],
      access: Access.owner,
      args: { ...fields, confirmation: Confirmation },
    }),
  ).toThrow("Command.Service has no key");
});
