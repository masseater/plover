import { Effect, Option } from "effect";
import { expect, test } from "vite-plus/test";

import { readinessOf } from "./readiness-probes.ts";

const down = (): Promise<never> => Promise.reject(new Error("down"));

/** @hime5 plover.readiness-probes.test.one-row */
const ONE_ROW = { ok: 1 };

const method =
  <Answer>(answer: Answer) =>
  (): Promise<Answer> =>
    Promise.resolve(answer);

const firstRow = (): Readonly<{ first: () => Promise<typeof ONE_ROW> }> => ({
  first: method(ONE_ROW),
});

/** @hime5 plover.readiness-probes.test.service */
const SERVICE = new Proxy({}, { has: (): boolean => true, get: (): typeof down => down });

/** @hime5 plover.readiness-probes.test.bindings */
const BINDINGS = {
  DB: { prepare: firstRow, batch: method([]), exec: method({}) },
  CACHE: {
    get: down,
    put: method(Option.none()),
    list: method({}),
    getWithMetadata: method({}),
  },
  ASSETS: SERVICE,
  NAME: "app",
};

test("every database, namespace and bucket is asked once, and other bindings are left out", () =>
  expect(readinessOf(BINDINGS).pipe(Effect.runPromise)).resolves.toStrictEqual({
    DB: true,
    CACHE: false,
  }));
