import { Effect, Option, pipe } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

import { authPath, logsPath, metricsPath, reportsPath, tracesPath } from "#/config/index.ts";
import { base } from "#/remotes/index.ts";

import { ACCESS_HEADER, accessSettings, remoteKeys } from "./access-check.ts";
import type { Fetch } from "./declaration.ts";
import { loginSettings } from "./login-auth.ts";
import { Verdicts, verdictOf } from "./private-gate.ts";
import type { LoginGate } from "./private-gate.ts";
import {
  NO_STORE,
  leavingSignIn,
  pathOf,
  requestUrl,
  signedIn,
  wantsPage,
} from "./sign-in-page.ts";

/** @hime5 plover.private-guard.forbidden */
const FORBIDDEN = 403;

/** @hime5 plover.private-guard.unauthorized */
const UNAUTHORIZED = 401;

/** @hime5 plover.private-guard.see-other */
const SEE_OTHER = 303;

/** @hime5 plover.private-guard.signed-out */
const SIGNED_OUT = "Sign in to use this app.";

/** @hime5 plover.private-guard.open */
const OPEN = [
  `${authPath(base)}/`,
  tracesPath(base),
  logsPath(base),
  metricsPath(base),
  reportsPath(base),
];

const loginGate = (
  page: Option.Option<string>,
  request: HttpServerRequest.HttpServerRequest,
  url: URL,
): Effect.Effect<Option.Option<LoginGate>> =>
  loginSettings.pipe(
    Effect.map((settings) =>
      pipe(
        page,
        Option.map((route) => ({
          page: pathOf(route),
          open: OPEN,
          signedIn: pipe(settings, Option.map(signedIn(request, url))),
        })),
      ),
    ),
  );

const toSignIn = (
  request: HttpServerRequest.HttpServerRequest,
  url: URL,
  page: string,
): HttpServerResponse.HttpServerResponse => {
  if (!wantsPage(request)) {
    return HttpServerResponse.text(SIGNED_OUT, { status: UNAUTHORIZED, headers: NO_STORE });
  }
  const next = encodeURIComponent(`${url.pathname}${url.search}`);
  return HttpServerResponse.empty({
    status: SEE_OTHER,
    headers: { ...NO_STORE, location: `${page}?next=${next}` },
  });
};

const privateGuarded =
  (page: Option.Option<string>) =>
  (fetch: Fetch["fetch"]): Fetch["fetch"] =>
    Effect.gen(function* guarded() {
      const request = yield* HttpServerRequest.HttpServerRequest;
      const url = yield* requestUrl(request);
      const login = yield* loginGate(page, request, url);
      const access = yield* accessSettings;
      const arrival = {
        host: request.headers["host"] ?? "",
        path: url.pathname,
        token: Option.fromNullishOr(request.headers[ACCESS_HEADER]),
      };
      const verdict = yield* verdictOf(arrival, { access, login, keysOf: remoteKeys }).pipe(
        Effect.withSpan("plover.private"),
      );
      return yield* Verdicts.$match(verdict, {
        Pass: () => fetch,
        Refuse: ({ reason }) =>
          Effect.succeed(HttpServerResponse.text(reason, { status: FORBIDDEN, headers: NO_STORE })),
        SignIn: ({ page: signIn }) => Effect.succeed(toSignIn(request, url, signIn)),
      });
    });

/** @internal */
export const loginGuarded =
  (page: Option.Option<string>, isPrivate: boolean) =>
  (fetch: Fetch["fetch"]): Fetch["fetch"] => {
    const left = Option.match(page, {
      onNone: () => fetch,
      onSome: (route) => leavingSignIn(route)(fetch),
    });
    if (isPrivate) {
      return privateGuarded(page)(left);
    }
    return left;
  };
