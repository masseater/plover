import { D1, Service } from "@alchemy.run/cloudflare-runtime/core/bindings";
import { servedWorker } from "@r_masseater/kelvorin/worker";
import { compatibility } from "@r_masseater/plover/stack";
import { Effect } from "effect";
import type { Scope } from "effect";
import { HttpBody } from "effect/http";
import { expect, test } from "vite-plus/test";

import { Linger } from "./linger.ts";

const { appWorker, built, localRuntime, migrations } = ploverTodo;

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

/** @hime5 plover-todo.linger.test.behind-front */
const behindFront = Effect.gen(function* behindFront() {
  const app = yield* appWorker;
  yield* servedWorker({ ...app, name: "here", databases: { PLOVER_STATE: migrations.state } });
  yield* servedWorker({
    ...app,
    name: "there",
    bindings: [...app.bindings, D1.local({ binding: "PLOVER_STATE" })],
  });
  return yield* servedWorker({
    name: "front",
    compatibility: { date: compatibility().date, flags: [] },
    modules: [{ name: "front.js", type: "ESModule", content: FRONT }],
    bindings: [
      Service.local({ binding: "here", scriptName: "here" }),
      Service.local({ binding: "there", scriptName: "there" }),
    ],
  });
});

/** @hime5 plover-todo.linger.test.answer */
type Answer = Readonly<{ status: number; body: string }>;

/** @hime5 plover-todo.linger.test.call */
type Call = Readonly<{ key: string; millis: number; cut?: number; isolate?: "here" | "there" }>;

/** @hime5 plover-todo.linger.test.caller */
type Caller = (call: Call) => Effect.Effect<Answer>;

/** @hime5 plover-todo.linger.test.never */
const NEVER = 0;

const calling =
  ({ client }: Effect.Success<typeof behindFront>): Caller =>
  ({ key, millis, cut = NEVER, isolate = "here" }) =>
    Effect.gen(function* call() {
      const answer = yield* client.post(`/_api/${Linger.key}`, {
        headers: { "idempotency-key": key, "x-cut": `${cut}`, "x-isolate": isolate },
        body: HttpBody.text(`{"millis":${millis}}`, "application/json"),
      });
      return { status: answer.status, body: yield* answer.text };
    }).pipe(Effect.orDie);

/** @hime5 plover-todo.linger.test.served */
const served = built.pipe(Effect.andThen(behindFront), Effect.map(calling));

const lingering = (
  walk: (linger: Caller) => Effect.Effect<void, never, Scope.Scope>,
): Promise<void> =>
  served.pipe(Effect.flatMap(walk), Effect.scoped, Effect.provide(localRuntime), Effect.runPromise);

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
