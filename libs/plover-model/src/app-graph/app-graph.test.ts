import { Array as Arr, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { guarded, ownerAccess } from "#/access/index.ts";
import { Catalog, Greeting } from "#/doubles/index.ts";

import { appGraphOf } from "./app-graph.ts";

/** @hime5 plover.app-graph.test.invalidates */
type Invalidates = (args: Readonly<{ shelf: string }>) => readonly unknown[];

/** @hime5 plover.app-graph.test.declared */
type Declared = Readonly<{ success?: unknown; invalidates: Invalidates }>;

const invalidating = (key: string, invalidates: Invalidates): Readonly<{ key: string }> => {
  const service = { key };
  guarded((_key, _options: Declared) => service)(key, {
    access: ownerAccess(),
    invalidates,
  });
  return service;
};

test("the graph names the queries a command invalidates, and says when they depend on its arguments", () => {
  const { services } = appGraphOf(
    "/",
    [],
    [
      invalidating("Clear", () => [Greeting, Catalog.entry({ shelf: "a" })]),
      invalidating("Move", ({ shelf }) => [Catalog.entry({ shelf })]),
    ],
  );

  expect(
    pipe(
      services,
      Arr.map(({ invalidates }) => invalidates),
    ),
  ).toStrictEqual([[Greeting.key, Catalog.key], ["(depends on the arguments)"]]);
});
