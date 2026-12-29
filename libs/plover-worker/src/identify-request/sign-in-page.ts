import { nextPage } from "@r_masseater/plover-render/next-page.ts";
import { Array as Arr, Context, Effect, Option, String as Str, pipe } from "effect";
import type { Scope } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import type { HttpServerError } from "effect/http";

import { base } from "#/remotes/index.ts";

import { authFor, isAllowed, loginSettings } from "./login-auth.ts";
import type { LoginSettings } from "./login-auth.ts";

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

/** @hime5 plover.sign-in-page.see-other */
const SEE_OTHER = 303;

/**
 * @hime5 plover.sign-in-page.no-store
 * @internal
 */
export const NO_STORE = { "cache-control": "no-store" } as const;

/** @internal */
export const pathOf = (route: string): string => {
  if (Str.startsWith("/")(route)) {
    return `${base}${Str.slice("/".length)(route)}`;
  }
  return `${base}${route}`;
};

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

/**
 * @hime5 plover.sign-in-page.signed-in-person
 * @internal
 */
export interface SignedInPerson {
  readonly user: string;
  readonly email: string;
}

const personOf =
  (request: HttpServerRequest.HttpServerRequest, url: URL) =>
  (settings: LoginSettings): Effect.Effect<Option.Option<SignedInPerson>> =>
    Effect.tryPromise({
      try: () =>
        authFor(settings, url.origin).api.getSession({ headers: new Headers(request.headers) }),
      catch: () => "session unreadable" as const,
    }).pipe(
      Effect.map((session) =>
        pipe(
          Option.fromNullishOr(session),
          Option.map(({ user: { id, email } }) => ({ user: id, email })),
          Option.filter(({ email }) => isAllowed(settings.allowed)(email)),
        ),
      ),
      Effect.orElseSucceed(Option.none),
      Effect.withSpan("plover.login.session"),
    );

/** @internal */
export const signedInPerson = (
  request: HttpServerRequest.HttpServerRequest,
): Effect.Effect<Option.Option<SignedInPerson>> =>
  Effect.gen(function* person() {
    const settings = yield* loginSettings;
    const url = yield* requestUrl(request);
    return yield* Option.match(settings, {
      onNone: () => Effect.succeedNone,
      onSome: personOf(request, url),
    });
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
): boolean => wantsPage(request) && url.pathname === pathOf(route);

/** @hime5 plover.sign-in-page.signed-in */
const signedIn = CurrentPerson.pipe(Effect.flatten, Effect.map(Option.isSome));

/** @internal */
export const leavingSignIn =
  (route: string) =>
  (fetch: Fetch["fetch"]): Fetch["fetch"] =>
    Effect.gen(function* leaving() {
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
