import type { Schema } from "effect";
import { expectTypeOf, test } from "vite-plus/test";

import { commandService } from "./command.ts";
import { queryService } from "./query.ts";
import type { ItemsBound } from "./query.ts";

/** @hime5 plover.declared-access.test.unkeyed */
interface Unkeyed {
  readonly unkeyed: unique symbol;
}

/** @hime5 plover.declared-access.test.no-stale */
const NO_STALE = 0;

/** @hime5 plover.declared-access.test.query */
const query = queryService<Unkeyed>();

/** @hime5 plover.declared-access.test.command */
const command = commandService<Unkeyed>();

type QueryOptions = Parameters<typeof query>[typeof FIRST];

type CommandOptions = Parameters<typeof command>[typeof FIRST];

/** @hime5 plover.declared-access.test.first */
const FIRST = 0;

test("a query and a command must declare who may call them", () => {
  expectTypeOf<QueryOptions>().toHaveProperty("access");
  expectTypeOf<{
    success: typeof Schema.String;
    staleTime: typeof NO_STALE;
  }>().not.toExtend<QueryOptions>();
  expectTypeOf<CommandOptions>().toHaveProperty("access");
});

test("a list query must bound its items", () => {
  expectTypeOf<ItemsBound<Schema.$Array<typeof Schema.String>>>().toEqualTypeOf<{
    readonly maxItems: number;
  }>();
  expectTypeOf<ItemsBound<typeof Schema.String>>().toEqualTypeOf<{ readonly maxItems?: never }>();
});
