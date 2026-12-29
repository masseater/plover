import { authPath } from "@r_masseater/plover-model/framework-paths";
import { Effect, Layer, Option } from "effect";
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

/** @hime5 plover.login-routes.client-error */
const CLIENT_ERROR = 400;

const clearedOnSignOut =
  ({ method, url }: Request) =>
  (response: HttpServerResponse.HttpServerResponse): HttpServerResponse.HttpServerResponse => {
    const signedOut = response.status < CLIENT_ERROR && method === "POST";
    if (signedOut && new URL(url).pathname === `${authPath(base)}${SIGN_OUT}`) {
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
          Effect.map(clearedOnSignOut(web)),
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
