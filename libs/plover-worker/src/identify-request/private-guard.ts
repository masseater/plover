import { CurrentPrincipal } from "@r_masseater/plover-model/access";
import { Effect, Option } from "effect";
import { HttpServerRequest } from "effect/http";

import { accessSettings } from "./access-check.ts";
import { identified, tokenOf } from "./identified.ts";
import { loginGate } from "./login-gate.ts";
import { dismissalOf } from "./private-gate.ts";
import { leavingSignIn, requestUrl } from "./sign-in-page.ts";
import type { Answered, Fetch } from "./sign-in-page.ts";
import { turnedAway } from "./turned-away.ts";

const privateGuarded = (page: Option.Option<string>): ((fetch: Fetch["fetch"]) => Fetch["fetch"]) =>
  Effect.fnUntraced(function* guarded(fetch: Fetch["fetch"]): Answered {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const url = yield* requestUrl(request);
    const login = yield* loginGate(page);
    const access = yield* accessSettings;
    const principal = yield* CurrentPrincipal;
    const arrival = { path: url.pathname, token: tokenOf(request), principal };
    const dismissal = yield* dismissalOf(arrival, { access, login }).pipe(
      Effect.withSpan("plover.private"),
    );
    return yield* Option.match(dismissal, {
      onNone: () => fetch,
      onSome: turnedAway(request, url),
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
      return left.pipe(privateGuarded(page), identified);
    }
    return left.pipe(identified);
  };
