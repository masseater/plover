import type { AppGraphOf } from "@r_masseater/plover-model/app-graph.ts";
import { Array as Arr, Effect, pipe } from "effect";
import { Response } from "miniflare";
import { expect, test } from "vite-plus/test";

import { apiFindings } from "./api-oracle.ts";
import type { Fetcher } from "./api-oracle.ts";

/** @hime5 plover.harness.api-oracle.test.origin */
const ORIGIN = new URL("http://localhost:8787/");

/** @hime5 plover.harness.api-oracle.test.graph */
const GRAPH: AppGraphOf = {
  base: "/",
  apps: [],
  services: [
    {
      key: "SaveNote",
      method: "POST",
      shape: "effect",
      access: "owner",
      args: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      dataClasses: [],
      invalidates: [],
    },
  ],
  tables: [],
  destinations: { server: [], userSupplied: false },
  flags: [],
};

/** @hime5 plover.harness.api-oracle.test.careless */
const careless: Fetcher = {
  dispatchFetch: () => Promise.resolve(new Response("boom", { status: 500 })),
};

test("a service that answers everyone, ignores other sites and dies on input breaks every API invariant", () =>
  Effect.gen(function* found() {
    const findings = yield* apiFindings(careless, ORIGIN, GRAPH);

    expect(
      pipe(
        findings,
        Arr.map(({ invariantId }) => invariantId),
        Arr.dedupe,
      ),
    ).toStrictEqual([
      "plover:oracle/access",
      "plover:oracle/cross-site",
      "plover:oracle/invalid-input",
      "plover:oracle/defect",
    ]);
  }).pipe(Effect.runPromise));
