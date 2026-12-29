import { Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { inChrome } from "#/browser-walk/index.ts";

import { probeAll } from "./probe-production.ts";

/** @hime5 production-probe.probe-production.test.closed-sites */
const CLOSED_SITES: readonly string[] = ["http://127.0.0.1:1/", "http://127.0.0.1:9/"];

/** @hime5 production-probe.probe-production.test.browsing */
const BROWSING = { timeout: 60_000 };

/** @hime5 production-probe.probe-production.test.chrome */
const CHROME = { name: "chrome", opened: inChrome, device: {} };

/** @hime5 production-probe.probe-production.test.broken */
const BROKEN = { name: "webkit", opened: Effect.die("no such library"), device: {} };

test("a site that does not answer hides no other site from the report", BROWSING, () =>
  Effect.gen(function* lostSites() {
    const { message } = yield* Effect.flip(
      probeAll([CHROME], { secret: "secret", sites: CLOSED_SITES }),
    );

    expect(message).toMatch(/127\.0\.0\.1:1\/ in chrome.*127\.0\.0\.1:9\/ in chrome/su);
  }).pipe(Effect.runPromise),
);

test("a browser that does not start hides no site another browser lost", BROWSING, () =>
  Effect.gen(function* lostBrowser() {
    const { message } = yield* Effect.flip(
      probeAll([BROKEN, CHROME], { secret: "secret", sites: CLOSED_SITES }),
    );

    expect(message).toMatch(/webkit did not run:.*no such library.*127\.0\.0\.1:1\/ in chrome/su);
  }).pipe(Effect.runPromise),
);
