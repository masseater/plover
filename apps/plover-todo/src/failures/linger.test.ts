import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { compatibility } from "@r_masseater/plover/stack";
import { Effect, Option } from "effect";
import type { Scope } from "effect";
import { Miniflare } from "miniflare";
import { expect, test } from "vite-plus/test";

import { Linger } from "./linger.ts";

const { appWorker, built, running } = ploverTodo;

/** @hime5 plover-todo.linger.test.linger-millis */
const LINGER_MILLIS = 1000;

/** @hime5 plover-todo.linger.test.too-long */
const TOO_LONG = 5000;

/** @hime5 plover-todo.linger.test.never */
const NEVER = 0;

/** @hime5 plover-todo.linger.test.soon */
const SOON = 300;

/** @hime5 plover-todo.linger.test.ok */
const OK = 200;

/** @hime5 plover-todo.linger.test.out-of-time */
const OUT_OF_TIME = 504;

/** @hime5 plover-todo.linger.test.cut-off */
const CUT_OFF = 599;

/** @hime5 plover-todo.linger.test.front */
const FRONT = `export default {
  async fetch(request, env) {
    const cut = Number(request.headers.get("x-cut"));
    const signal = cut > 0 ? AbortSignal.timeout(cut) : undefined;
    try {
      return await env.APP.fetch(request, { signal });
    } catch {
      return new Response("cut", { status: ${CUT_OFF} });
    }
  },
};`;

type AppWorker = Effect.Success<typeof appWorker>;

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
          env: { APP: { type: "worker", worker: "app" } },
        },
      },
      app,
    ],
  });

/** @hime5 plover-todo.linger.test.answer */
type Answer = Readonly<{ status: number; replayed: boolean; body: string }>;

/** @hime5 plover-todo.linger.test.call */
type Call = Readonly<{ key: string; millis: number; cut: number }>;

/** @hime5 plover-todo.linger.test.caller */
type Caller = (call: Call) => Effect.Effect<Answer>;

const calling =
  (miniflare: Miniflare) =>
  (url: URL): Caller =>
  ({ key, millis, cut }) =>
    Effect.promise(() =>
      miniflare.dispatchFetch(new URL(`/_api/${Linger.key}`, url), {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key, "x-cut": `${cut}` },
        body: `{"millis":${millis}}`,
      }),
    ).pipe(
      Effect.flatMap((response) =>
        Effect.promise(() => response.text()).pipe(
          Effect.map((body) => ({
            status: response.status,
            replayed: Option.contains(
              Option.fromNullishOr(response.headers.get("idempotent-replayed")),
              "true",
            ),
            body,
          })),
        ),
      ),
    );

/** @hime5 plover-todo.linger.test.linger-behind-front */
const lingerBehindFront = Effect.gen(function* rig() {
  yield* built;
  const miniflare = yield* running(appWorker.pipe(Effect.map(behindFront)));
  const url = yield* Effect.promise(() => miniflare.ready);
  return calling(miniflare)(url);
});

const lingering = (
  walk: (linger: Caller) => Effect.Effect<void, never, Scope.Scope>,
): Promise<void> =>
  lingerBehindFront.pipe(
    Effect.flatMap(walk),
    Effect.scoped,
    Effect.provide(nodeServices),
    Effect.runPromise,
  );

test("a command whose caller left runs to its end, and a repeat of its key gets that answer", () =>
  lingering((linger) =>
    Effect.gen(function* left() {
      const lost = yield* linger({ key: "left", millis: LINGER_MILLIS, cut: SOON });
      const repeat = yield* linger({ key: "left", millis: LINGER_MILLIS, cut: NEVER });

      expect(lost.status).toBe(CUT_OFF);
      expect(repeat).toStrictEqual({ status: OK, replayed: true, body: "1" });
    }),
  ));

test("calls that share a key at the same time run the command once, and the Worker goes on to answer the next call", () =>
  lingering((linger) =>
    Effect.gen(function* together() {
      const call = linger({ key: "together", millis: LINGER_MILLIS, cut: NEVER });
      const answers = yield* Effect.all([call, call], { concurrency: "unbounded" });
      const next = yield* linger({ key: "next", millis: NEVER, cut: NEVER });

      expect(answers).toStrictEqual(
        expect.arrayContaining([
          { status: OK, replayed: false, body: "1" },
          { status: OK, replayed: true, body: "1" },
        ]),
      );
      expect(next).toStrictEqual({ status: OK, replayed: false, body: "2" });
    }),
  ));

test("a command that ran out of time answers a repeat of its key the same way and does not run again", () =>
  lingering((linger) =>
    Effect.gen(function* late() {
      const call = linger({ key: "late", millis: TOO_LONG, cut: NEVER });
      const first = yield* call;
      const repeat = yield* call;
      const next = yield* linger({ key: "next", millis: NEVER, cut: NEVER });

      expect(first).toMatchObject({ status: OUT_OF_TIME, replayed: false });
      expect(repeat).toStrictEqual({ ...first, replayed: true });
      expect(next.body).toBe("2");
    }),
  ));
