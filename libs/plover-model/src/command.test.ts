import { Schema } from "effect";
import { expect, expectTypeOf, test } from "vite-plus/test";

import { ownerAccess } from "./access.ts";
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
