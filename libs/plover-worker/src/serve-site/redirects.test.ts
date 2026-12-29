import { Effect } from "effect";
import { HttpRouter } from "effect/http";
import { expect, test } from "vite-plus/test";

import { retiredRoutes } from "./redirects.ts";

/** @hime5 plover.redirects.test.site */
const SITE = "https://app.example";

/** @hime5 plover.redirects.test.permanent */
const PERMANENT = 308;

/** @hime5 plover.redirects.test.gone */
const GONE = 410;

/** @hime5 plover.redirects.test.visibility */
const VISIBILITY = {
  origin: SITE,
  image: "/og.png",
  indexed: true,
  routes: ["/", "/notes/:id", "/files/*", "/old"],
  redirects: { "/notes/:id": "/posts/:id/read", "/files/*": "/library/*" },
  gone: ["/old"],
} as const;

const answered = (path: string): Effect.Effect<Readonly<Record<string, unknown>>> => {
  const app = HttpRouter.addAll(retiredRoutes({ visibility: VISIBILITY }));
  return Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(app, { disableLogger: true })),
    ({ handler }) => Effect.promise(() => handler(new Request(`${SITE}${path}`))),
    ({ dispose }) => Effect.promise(dispose),
  ).pipe(
    Effect.map(({ status, headers }) => ({ status, location: headers.get("location") ?? "" })),
  );
};

test("a moved page answers with its new address, which keeps the parameters and the query", () =>
  Effect.gen(function* moved() {
    const note = yield* answered("/notes/a%20b?from=mail");
    const file = yield* answered("/files/2026/a.txt");

    expect({ note, file }).toStrictEqual({
      note: { status: PERMANENT, location: "/posts/a%20b/read?from=mail" },
      file: { status: PERMANENT, location: "/library/2026/a.txt" },
    });
  }).pipe(Effect.runPromise));

test("a page that was removed answers that it is gone", () =>
  Effect.gen(function* removed() {
    const old = yield* answered("/old");

    expect(old).toStrictEqual({ status: GONE, location: "" });
  }).pipe(Effect.runPromise));
