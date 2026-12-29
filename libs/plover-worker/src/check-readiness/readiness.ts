import { Array as Arr, Effect, Record as Rec, pipe } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { base } from "#/remotes/index.ts";
import { workerEnv } from "#/worker-env/index.ts";

import { readinessOf } from "./readiness-probes.ts";

/** @hime5 plover.readiness.ready */
const READY = 200;

/** @hime5 plover.readiness.unavailable */
const UNAVAILABLE = 503;

/** @hime5 plover.readiness.no-store */
const NO_STORE = { "cache-control": "no-store" };

/** @hime5 plover.readiness.verdict */
interface Verdict {
  readonly status: number;
  readonly state: "ready" | "unavailable";
}

const verdictOf = (bindings: Readonly<Record<string, boolean>>): Verdict => {
  if (pipe(Rec.values(bindings), Arr.every(Boolean))) {
    return { status: READY, state: "ready" };
  }
  return { status: UNAVAILABLE, state: "unavailable" };
};

/**
 * @hime5 plover.readiness.ready-route
 * @internal
 */
export const readyRoute: HttpRouter.Route = HttpRouter.route(
  "GET",
  `${base}_ready`,
  Effect.suspend(() => readinessOf({ ...workerEnv() })).pipe(
    Effect.flatMap((bindings) => {
      const { status, state } = verdictOf(bindings);
      return HttpServerResponse.json({ status: state, bindings }, { status, headers: NO_STORE });
    }),
    Effect.orDie,
  ),
);
