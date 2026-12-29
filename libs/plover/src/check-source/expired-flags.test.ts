import { Array as Arr, Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { expiredFlagFindings } from "./expired-flags.ts";
import { findingsIn } from "./source-gate.ts";

const invariantsOf = (code: string): Promise<readonly string[]> =>
  findingsIn(
    { name: "flags", contract: "", reach: "app", findings: expiredFlagFindings("2026-12-15") },
    "/app/src/flags.ts",
    code,
  ).pipe(Effect.map(Arr.map(({ invariantId }) => invariantId)), Effect.runPromise);

test("a flag past its expiry fails the build, and one still running passes", () =>
  expect(
    invariantsOf(`
      export const oldMenu = defineFlag({ key: "old-menu", expiresOn: "2026-12-14", defaultValue: false });
      export const oldTabs = defineFlag({ key: "old-tabs", expiresOn: "2026-9-1", defaultValue: false });
      export const newMenu = defineFlag({ key: "new-menu", expiresOn: "2026-12-15", defaultValue: true });
    `),
  ).resolves.toStrictEqual(["plover/expired-flag", "plover/expired-flag"]));
