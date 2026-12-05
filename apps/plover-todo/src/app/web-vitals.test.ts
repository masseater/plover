import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { built, withMiniflare } from "./todos.test.support.ts";
import { measuredVitals } from "./web-vitals.test.support.ts";

const LCP_BUDGET = 2500;
const CLS_BUDGET = 0.1;
const INP_BUDGET = 200;
const NOTHING = 0;

test("a plover page loads and answers a click within the Web Vitals budget", () =>
  Effect.gen(function* vitals() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const url = yield* Effect.promise(() => miniflare.ready);
    const { lcp, cls, inp } = yield* measuredVitals(url);

    expect({
      lcp: lcp > NOTHING && lcp <= LCP_BUDGET,
      cls: cls <= CLS_BUDGET,
      inp: inp <= INP_BUDGET,
    }).toStrictEqual({ lcp: true, cls: true, inp: true });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
