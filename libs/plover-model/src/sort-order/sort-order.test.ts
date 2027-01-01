import { Schema } from "effect";
import { expect, expectTypeOf, test } from "vite-plus/test";

import { readSort, sortBy } from "./sort-order.ts";

/** @hime5 plover.sort-order.test.search */
const Search = Schema.Struct({ sort: sortBy(["placed", "total"], "-placed") });

test("a list is sorted by one of its columns, either way, and by the given one when nothing is said", () => {
  const decode = Schema.decodeUnknownOption(Search);

  expect(decode({})).toMatchObject({ value: { sort: "-placed" } });
  expect(decode({ sort: "total" })).toMatchObject({ value: { sort: "total" } });
  expect(decode({ sort: "price" })).toMatchObject({ _tag: "None" });
});

test("the server reads the column by its name and never another one", () => {
  const read = readSort("-total" satisfies (typeof Search.Type)["sort"]);

  expectTypeOf(read.column).toEqualTypeOf<"total">();

  expect(read).toStrictEqual({ column: "total", descending: true });
});
