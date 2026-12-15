import { Array as Arr, Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { rawConsoleGate } from "./raw-console.ts";
import { findingsIn } from "./source-gate.ts";

const invariantsOf = (code: string): Promise<readonly string[]> =>
  findingsIn(rawConsoleGate, "/app/src/page.server.ts", code).pipe(
    Effect.map(Arr.map(({ invariantId }) => invariantId)),
    Effect.runPromise,
  );

test("console calls and references fail the build, in browser and server code alike", () =>
  expect(
    invariantsOf(`
      console.log("x");
      const warn = console["warn"];
    `),
  ).resolves.toStrictEqual(["plover/raw-console", "plover/raw-console"]));

test("console in a string and a logger named otherwise pass", () =>
  expect(
    invariantsOf(`
      const usage = "console.log(song)";
      logger.console.log("x");
    `),
  ).resolves.toStrictEqual([]));
