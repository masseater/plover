import { Effect } from "effect";
import { HttpServerResponse } from "effect/http";
import type { HttpServerRequest } from "effect/http";

import { problemAnswer } from "#/answer-problem/index.ts";

import { Dismissals } from "./private-gate.ts";
import type { Dismissal } from "./private-gate.ts";
import { NO_STORE, wantsPage } from "./sign-in-page.ts";

/** @hime5 plover.turned-away.forbidden */
const FORBIDDEN = 403;

/** @hime5 plover.turned-away.unauthorized */
const UNAUTHORIZED = 401;

/** @hime5 plover.turned-away.see-other */
const SEE_OTHER = 303;

/** @hime5 plover.turned-away.signed-out */
const SIGNED_OUT = "Sign in to use this app.";

const toSignIn = (
  request: HttpServerRequest.HttpServerRequest,
  url: URL,
  page: string,
): Effect.Effect<HttpServerResponse.HttpServerResponse> => {
  if (!wantsPage(request)) {
    return problemAnswer(UNAUTHORIZED, url.href, SIGNED_OUT);
  }
  const next = encodeURIComponent(`${url.pathname}${url.search}`);
  return Effect.succeed(
    HttpServerResponse.empty({
      status: SEE_OTHER,
      headers: { ...NO_STORE, location: `${page}?next=${next}` },
    }),
  );
};

const refused = (
  request: HttpServerRequest.HttpServerRequest,
  url: URL,
  reason: string,
): Effect.Effect<HttpServerResponse.HttpServerResponse> => {
  if (!wantsPage(request)) {
    return problemAnswer(FORBIDDEN, url.href, reason);
  }
  return Effect.succeed(HttpServerResponse.text(reason, { status: FORBIDDEN, headers: NO_STORE }));
};

/** @internal */
export const turnedAway = (
  request: HttpServerRequest.HttpServerRequest,
  url: URL,
): ((dismissal: Dismissal) => Effect.Effect<HttpServerResponse.HttpServerResponse>) =>
  Dismissals.$match({
    Refuse: ({ reason }) => refused(request, url, reason),
    SignIn: ({ page }) => toSignIn(request, url, page),
  });
