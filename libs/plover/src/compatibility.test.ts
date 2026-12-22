import { DEFAULT_COMPATIBILITY_DATE } from "@alchemy.run/cloudflare-runtime/core/internal/constants";
import { expect, test } from "vite-plus/test";

import { compatibility, toolingCompatibility } from "./compatibility.ts";

test("local tools run the Worker on the compatibility date and flags it deploys with", () => {
  expect(toolingCompatibility.date).toBe(compatibility().date);
  expect(toolingCompatibility.flags).toStrictEqual(
    expect.arrayContaining([...compatibility().flags]),
  );
});

test("a deployed Worker gets Alchemy's date, refuses fetches to private addresses and does not repeat nodejs_compat", () => {
  expect(compatibility()).toStrictEqual({
    date: DEFAULT_COMPATIBILITY_DATE,
    flags: ["global_fetch_strictly_public"],
  });
});

test("local tools see nodejs_compat, because they detect Node support only from the flag", () => {
  expect(toolingCompatibility.flags).toContain("nodejs_compat");
});
