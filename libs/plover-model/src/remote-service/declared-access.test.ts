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

const query = queryService<Unkeyed>();

const command = commandService<Unkeyed>();

type QueryOptions = Parameters<typeof query>[typeof START_INDEX];

type CommandOptions = Parameters<typeof command>[typeof START_INDEX];

/** @hime5 plover.declared-access.test.start-index */
const START_INDEX = 0;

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
