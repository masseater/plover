import { Effect } from "effect";
import { HttpRouter } from "effect/http";
import { expect, test } from "vite-plus/test";

import { webRoutes } from "./web-routes.ts";

/** @hime5 plover.web-routes.test.defect */
const DEFECT = 500;

const echo = (request: Request): Promise<Response> =>
  Promise.resolve(new Response(`${request.method} ${new URL(request.url).pathname}`));

const failing = (): Promise<Response> => Promise.reject(new Error("down"));

/** @hime5 plover.web-routes.test.routes */
const routes = webRoutes([
  { methods: ["GET", "POST"], path: "/echo/*", serve: echo },
  { methods: ["GET"], path: "/down", serve: failing },
]);

/** @hime5 plover.web-routes.test.open-handler */
const openHandler = Effect.sync(() => HttpRouter.toWebHandler(routes, { disableLogger: true }));

/** @hime5 plover.web-routes.test.answer */
type Answer = Readonly<{ status: number; body: string }>;

const read = (response: Response): Effect.Effect<Answer> =>
  Effect.promise(() => response.text()).pipe(
    Effect.map((body) => ({ status: response.status, body })),
  );

const answer = (method: string, path: string): Effect.Effect<Answer> =>
  Effect.acquireUseRelease(
    openHandler,
    ({ handler }) =>
      Effect.promise(() => handler(new Request(`http://localhost${path}`, { method }))).pipe(
        Effect.flatMap(read),
      ),
    ({ dispose }) => Effect.promise(dispose),
  );

test("serves each listed method with the web handler and leaves the others unrouted", () =>
  Effect.gen(function* served() {
    const get = yield* answer("GET", "/echo/a/b");
    const post = yield* answer("POST", "/echo/a");
    const put = yield* answer("PUT", "/echo/a");

    expect({ get, post, put: put.status }).toStrictEqual({
      get: { status: 200, body: "GET /echo/a/b" },
      post: { status: 200, body: "POST /echo/a" },
      put: 404,
    });
  }).pipe(Effect.runPromise));

test("answers a rejected web handler with a 500", () =>
  Effect.gen(function* down() {
    const { status } = yield* answer("GET", "/down");

    expect(status).toBe(DEFECT);
  }).pipe(Effect.runPromise));
