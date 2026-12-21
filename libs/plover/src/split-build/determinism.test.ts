import { Array as Arr, Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { determinismGate } from "./determinism.ts";
import { findingsIn } from "./source-gate.ts";

/** @hime5 plover.determinism.test.flagged-uses */
const FLAGGED_USES = 9;

const invariantsOf = (code: string): Promise<readonly string[]> =>
  findingsIn(determinismGate, "/app/src/page.server.ts", code).pipe(
    Effect.map(Arr.map(({ invariantId }) => invariantId)),
    Effect.runPromise,
  );

test("the wall clock, unseeded randomness, the global fetch and real timers fail the build", () =>
  expect(
    invariantsOf(`
      const now = Date.now();
      const today = new Date();
      const roll = Math.random();
      const id = crypto.randomUUID();
      const other = globalThis.crypto.randomUUID();
      fetch("https://example.com");
      globalThis.fetch("https://example.com");
      setTimeout(() => {}, 10);
      setInterval(() => {}, 10);
    `),
  ).resolves.toStrictEqual(Arr.replicate("plover/determinism", FLAGGED_USES)));

test("dates from an instant, Effect's services and names in strings pass", () =>
  expect(
    invariantsOf(`
      const then = new Date(0);
      const made = Effect.sleep("1 second");
      const usage = "Date.now()";
      const client = HttpClient.HttpClient;
      class Worker { fetch(request) { return request; } }
    `),
  ).resolves.toStrictEqual([]));

test("calls and members named like Object.prototype members are not mistaken for flagged ones", () =>
  expect(
    invariantsOf(`
      const value = valueOf();
      const text = toString();
      const own = hasOwnProperty("fetch");
      const kind = constructor();
      const nested = globalThis.valueOf();
      const date = Date.valueOf();
      const math = Math.toString();
      const maker = crypto.constructor;
      const via = Date["hasOwnProperty"];
    `),
  ).resolves.toStrictEqual([]));
