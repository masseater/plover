import { inMemoryState } from "alchemy/State";
import type { CreatedResourceState } from "alchemy/State";
import { Array as Arr, Effect, Option, Record as Rec, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { ownerStack } from "./owner-stack.ts";

const created = (fqn: string): CreatedResourceState => ({
  resourceType: "Cloudflare.Vectorize.Index",
  namespace: Option.getOrUndefined(Option.none()),
  fqn,
  logicalId: fqn,
  instanceId: fqn,
  providerVersion: 0,
  status: "created",
  downstream: [],
  bindings: [],
  props: {},
  attr: {},
});

const prodStage = (
  fqns: readonly string[],
): Record<string, Record<string, CreatedResourceState>> => ({
  prod: pipe(
    fqns,
    Arr.map((fqn) => [fqn, created(fqn)] as const),
    Rec.fromEntries,
  ),
});

const resolve = (stacks: Readonly<Record<string, readonly string[]>>): Promise<unknown> => {
  const state = inMemoryState(pipe(stacks, Rec.map(prodStage)));
  return ownerStack.pipe(Effect.provide(state), Effect.runPromise);
};

test("finds the stack that holds DeckSearchIndex at prod in the state", () =>
  expect(resolve({ site: ["Worker"], holder: ["DeckSearchIndex"] })).resolves.toStrictEqual({
    stack: "holder",
    stage: "prod",
  }));

test("stops when no stack holds DeckSearchIndex", () =>
  expect(resolve({ site: ["Worker"] })).rejects.toThrow("No stack holds DeckSearchIndex"));

test("stops when two stacks hold DeckSearchIndex", () =>
  expect(resolve({ first: ["DeckSearchIndex"], second: ["DeckSearchIndex"] })).rejects.toThrow(
    "2 stacks hold DeckSearchIndex",
  ));
