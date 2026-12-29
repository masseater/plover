import { Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { inChrome } from "#/browser-walk/index.ts";

import { probeAll } from "./probe-production.ts";

/** @hime5 production-probe.probe-production.test.closed-sites */
const CLOSED_SITES: readonly string[] = ["http://127.0.0.1:1/", "http://127.0.0.1:9/"];

/** @hime5 production-probe.probe-production.test.browsing */
const BROWSING = { timeout: 60_000 };

test("a site that does not answer hides no other site from the report", BROWSING, () =>
  Effect.gen(function* lostSites() {
    const { message } = yield* Effect.flip(
      probeAll([{ opened: inChrome, device: {} }], { secret: "secret", sites: CLOSED_SITES }),
    );

    expect(message).toMatch(/127\.0\.0\.1:1\/ in chromium.*127\.0\.0\.1:9\/ in chromium/su);
  }).pipe(Effect.runPromise),
);
