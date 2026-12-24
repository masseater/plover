import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { compatibility } from "@r_masseater/plover/stack";
import { Effect } from "effect";
import type { Scope } from "effect";
import { Miniflare } from "miniflare";
import { expect, test } from "vite-plus/test";

import { Linger } from "./linger.ts";

const { appWorker, built, migrated, running } = ploverTodo;

/** @hime5 plover-todo.linger.test.cut-off */
const CUT_OFF = 599;

/** @hime5 plover-todo.linger.test.front */
const FRONT = `export default {
  async fetch(request, env) {
    const cut = Number(request.headers.get("x-cut"));
    const signal = cut > 0 ? AbortSignal.timeout(cut) : undefined;
    try {
      return await env[request.headers.get("x-isolate")].fetch(request, { signal });
    } catch {
      return new Response("cut", { status: ${CUT_OFF} });
    }
  },
};`;

type AppWorker = Effect.Success<typeof appWorker>;

const isolateOf = (app: AppWorker, name: string): AppWorker => ({
  config: {
    ...app.config,
    name,
    env: { ...app.config.env, PLOVER_STATE: { type: "d1", id: "state" } },
  },
});

const behindFront = (app: AppWorker): Miniflare =>
  new Miniflare({
    workers: [
      {
        config: {
          name: "front",
          compatibilityDate: compatibility().date,
          manifest: {
            mainModule: "front.js",
            modules: { "front.js": { type: "esm", contents: FRONT } },
          },
          env: {
            here: { type: "worker", worker: "here" },
            there: { type: "worker", worker: "there" },
          },
        },
      },
      isolateOf(app, "here"),
      isolateOf(app, "there"),
    ],
  });

/** @hime5 plover-todo.linger.test.state-database */
const STATE_DATABASE = {
  name: "PLOVER_STATE",
  worker: "here",
  migration: ["state", "0001_state", "migration.sql"],
};

/** @hime5 plover-todo.linger.test.answer */
type Answer = Readonly<{ status: number; body: string }>;

/** @hime5 plover-todo.linger.test.call */
type Call = Readonly<{ key: string; millis: number; cut?: number; isolate?: "here" | "there" }>;

/** @hime5 plover-todo.linger.test.caller */
type Caller = (call: Call) => Effect.Effect<Answer>;

/** @hime5 plover-todo.linger.test.never */
const NEVER = 0;

const calling =
  (miniflare: Miniflare) =>
  (url: URL): Caller =>
  ({ key, millis, cut = NEVER, isolate = "here" }) =>
    Effect.promise(() =>
      miniflare.dispatchFetch(new URL(`/_api/${Linger.key}`, url), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": key,
          "x-cut": `${cut}`,
          "x-isolate": isolate,
        },
        body: `{"millis":${millis}}`,
      }),
    ).pipe(
      Effect.flatMap((response) =>
        Effect.promise(() => response.text()).pipe(
          Effect.map((body) => ({ status: response.status, body })),
        ),
      ),
    );

/** @hime5 plover-todo.linger.test.served */
const served = Effect.gen(function* rig() {
  yield* built;
  const miniflare = yield* running(appWorker.pipe(Effect.map(behindFront)));
  const url = yield* Effect.promise(() => miniflare.ready);
  yield* migrated(miniflare, STATE_DATABASE);
  return calling(miniflare)(url);
});

const lingering = (
  walk: (linger: Caller) => Effect.Effect<void, never, Scope.Scope>,
): Promise<void> =>
  served.pipe(Effect.flatMap(walk), Effect.scoped, Effect.provide(nodeServices), Effect.runPromise);

/** @hime5 plover-todo.linger.test.linger-millis */
const LINGER_MILLIS = 1000;

/** @hime5 plover-todo.linger.test.over-the-limit */
const OVER_THE_LIMIT = 3000;

/** @hime5 plover-todo.linger.test.at-once */
const AT_ONCE = 0;

/** @hime5 plover-todo.linger.test.soon */
const SOON = 300;

/** @hime5 plover-todo.linger.test.ok */
const OK = 200;

/** @hime5 plover-todo.linger.test.out-of-time */
const OUT_OF_TIME = 504;

test("a command whose caller left runs to its end, and a repeat of its key gets that answer from another isolate", () =>
  lingering((linger) =>
    Effect.gen(function* left() {
      const lost = yield* linger({ key: "left", millis: LINGER_MILLIS, cut: SOON });
      const repeat = yield* linger({ key: "left", millis: LINGER_MILLIS, isolate: "there" });
      const next = yield* linger({ key: "next", millis: AT_ONCE, isolate: "there" });

      expect(lost.status).toBe(CUT_OFF);
      expect(repeat).toStrictEqual({ status: OK, body: "1" });
      expect(next).toStrictEqual({ status: OK, body: "1" });
    }),
  ));

test("calls that share a key at the same time run the command once across isolates, and both isolates go on to answer", () =>
  lingering((linger) =>
    Effect.gen(function* together() {
      const call = { key: "together", millis: LINGER_MILLIS };
      const answers = yield* Effect.all(
        [linger(call), linger(call), linger({ ...call, isolate: "there" })],
        { concurrency: "unbounded" },
      );
      const here = yield* linger({ key: "here", millis: AT_ONCE });
      const there = yield* linger({ key: "there", millis: AT_ONCE, isolate: "there" });
      const answer = { status: OK, body: "1" };

      expect(answers).toStrictEqual([answer, answer, answer]);
      expect(["1 2", "2 1"]).toContain(`${here.body} ${there.body}`);
    }),
  ));

test("a command that ran out of time runs to its end, and a repeat of its key gets the real answer", () =>
  lingering((linger) =>
    Effect.gen(function* late() {
      const first = yield* linger({ key: "late", millis: OVER_THE_LIMIT });
      const repeat = yield* linger({ key: "late", millis: OVER_THE_LIMIT });
      const next = yield* linger({ key: "next", millis: AT_ONCE });

      expect(first.status).toBe(OUT_OF_TIME);
      expect(repeat).toStrictEqual({ status: OK, body: "1" });
      expect(next).toStrictEqual({ status: OK, body: "2" });
    }),
  ));
