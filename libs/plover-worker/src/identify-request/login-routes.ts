import { authPath } from "@r_masseater/plover-model/config/index.ts";
import { Effect, Layer, Option, String as Str } from "effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import { base } from "#/remotes/index.ts";

import { authFor, loginSettings } from "./login-auth.ts";
import { NO_LOGIN_BINDINGS } from "./private-gate.ts";

/** @hime5 plover.login-routes.unavailable */
const UNAVAILABLE = 503;

/** @hime5 plover.login-routes.sign-out */
const SIGN_OUT = "/sign-out";

/** @hime5 plover.login-routes.cleared */
const CLEARED = '"cache", "cookies", "storage"';

const clearedOnSignOut =
  (url: string) =>
  (response: HttpServerResponse.HttpServerResponse): HttpServerResponse.HttpServerResponse => {
    if (Str.endsWith(SIGN_OUT)(new URL(url).pathname)) {
      return response.pipe(HttpServerResponse.setHeader("clear-site-data", CLEARED));
    }
    return response;
  };

const answered = (
  request: HttpServerRequest.HttpServerRequest,
): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
  Effect.gen(function* answer() {
    const settings = yield* loginSettings;
    const web = yield* HttpServerRequest.toWeb(request).pipe(Effect.orDie);
    return yield* Option.match(settings, {
      onNone: () =>
        Effect.succeed(HttpServerResponse.text(NO_LOGIN_BINDINGS, { status: UNAVAILABLE })),
      onSome: (found) =>
        Effect.promise(() => authFor(found, new URL(web.url).origin).handler(web)).pipe(
          Effect.map(HttpServerResponse.fromWeb),
          Effect.map(clearedOnSignOut(web.url)),
        ),
    });
  }).pipe(Effect.withSpan("plover.login"));

/** @internal */
export const loginRoutes = (enabled: boolean): Layer.Layer<never, never, HttpRouter.HttpRouter> => {
  if (!enabled) {
    return Layer.empty;
  }
  return HttpRouter.add("*", `${authPath(base)}/*`, answered);
};
