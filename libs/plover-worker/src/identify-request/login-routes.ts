import { authPath } from "@r_masseater/plover-model/framework-paths";
import { Effect, Layer, Option, pipe } from "effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import type { LoginServer } from "#/login-contract/index.ts";
import { base } from "#/remotes/index.ts";
import { loginServer } from "#/serve-login/index.ts";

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

const answeredBy = ({
  answer,
}: LoginServer): ((
  request: HttpServerRequest.HttpServerRequest,
) => Effect.Effect<HttpServerResponse.HttpServerResponse>) =>
  Effect.fn(function* answered(
    request: HttpServerRequest.HttpServerRequest,
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
    const web = yield* HttpServerRequest.toWeb(request).pipe(Effect.orDie);
    const response = yield* answer(web);
    return Option.match(response, {
      onNone: () => HttpServerResponse.text(NO_LOGIN_BINDINGS, { status: UNAVAILABLE }),
      onSome: (found) => pipe(found, HttpServerResponse.fromWeb, clearedOnSignOut(web)),
    });
  }, Effect.withSpan("plover.login"));

/** @internal */
export const loginRoutes = (enabled: boolean): Layer.Layer<never, never, HttpRouter.HttpRouter> =>
  pipe(
    loginServer,
    Option.filter(() => enabled),
    Option.match({
      onNone: () => Layer.empty,
      onSome: (server) => HttpRouter.add("*", `${authPath(base)}/*`, answeredBy(server)),
    }),
  );
