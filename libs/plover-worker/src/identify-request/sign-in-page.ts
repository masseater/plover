import { pagePath } from "@r_masseater/plover-model/app-definition";
import { nextPage } from "@r_masseater/plover-render/next-page";
import { Array as Arr, Context, Effect, Option, String as Str, pipe } from "effect";
import type { Scope } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import type { HttpServerError } from "effect/http";

import type { SignedInPerson } from "#/login-contract/index.ts";
import { base } from "#/remotes/index.ts";
import { loginServer } from "#/serve-login/index.ts";

/**
 * @hime5 plover.sign-in-page.fetch
 * @internal
 */
export interface Fetch {
  readonly fetch: Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    HttpServerError.HttpServerError,
    Scope.Scope | HttpServerRequest.HttpServerRequest
  >;
}

/**
 * @internal
 * @hime5 plover-worker.identify-request.sign-in-page.answered
 */
export type Answered = Effect.fn.Return<
  Effect.Success<Fetch["fetch"]>,
  Effect.Error<Fetch["fetch"]>,
  Effect.Services<Fetch["fetch"]>
>;

/** @hime5 plover.sign-in-page.see-other */
const SEE_OTHER = 303;

/**
 * @hime5 plover.sign-in-page.no-store
 * @internal
 */
export const NO_STORE = { "cache-control": "no-store" } as const;

/** @internal */
export const wantsPage = (request: HttpServerRequest.HttpServerRequest): boolean =>
  Arr.contains(["GET", "HEAD"], request.method) &&
  pipe(request.headers["accept"] ?? "", Str.includes("text/html"));

/** @internal */
export const requestUrl = (request: HttpServerRequest.HttpServerRequest): Effect.Effect<URL> =>
  HttpServerRequest.toURL(request).pipe(
    Effect.fromOption,
    Effect.orElseSucceed(() => new URL(request.url, "http://localhost")),
  );

/** @internal */
export const signedInPerson = (
  request: HttpServerRequest.HttpServerRequest,
): Effect.Effect<Option.Option<SignedInPerson>> =>
  Option.match(loginServer, {
    onNone: () => Effect.succeedNone,
    onSome: ({ personOf }) =>
      requestUrl(request).pipe(
        Effect.flatMap(({ origin }) => personOf({ headers: new Headers(request.headers), origin })),
      ),
  });

/**
 * @hime5 plover.sign-in-page.current-person
 * @internal
 */
export const CurrentPerson = Context.Reference<Effect.Effect<Option.Option<SignedInPerson>>>(
  "plover/CurrentPerson",
  { defaultValue: () => Effect.succeedNone },
);

const isSignInPage = (
  request: HttpServerRequest.HttpServerRequest,
  url: URL,
  route: string,
): boolean => wantsPage(request) && url.pathname === pagePath(base)(route);

/** @hime5 plover.sign-in-page.signed-in */
const signedIn = CurrentPerson.pipe(Effect.flatten, Effect.map(Option.isSome));

/** @internal */
export const leavingSignIn = (route: string): ((fetch: Fetch["fetch"]) => Fetch["fetch"]) =>
  Effect.fnUntraced(function* leaving(fetch: Fetch["fetch"]): Answered {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const url = yield* requestUrl(request);
    const inside = isSignInPage(request, url, route) && (yield* signedIn);
    if (!inside) {
      return yield* fetch;
    }
    return HttpServerResponse.empty({
      status: SEE_OTHER,
      headers: { ...NO_STORE, location: nextPage(url.href) },
    });
  });
