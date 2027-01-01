import { Effect, Option, pipe } from "effect";

import type { LoginServer, SignedInPerson, Visitor } from "#/login-contract/index.ts";

import { authFor, isAllowed, loginSettings } from "./login-auth.ts";
import type { LoginSettings } from "./login-auth.ts";

const sessionOf =
  ({ headers, origin }: Visitor) =>
  (settings: LoginSettings): Effect.Effect<Option.Option<SignedInPerson>> => {
    const { api } = authFor(settings, origin);
    return Effect.promise(() => api.getSession({ headers })).pipe(
      Effect.map((session) =>
        pipe(
          Option.fromNullishOr(session),
          Option.map(({ user: { id, email } }) => ({ user: id, email })),
          Option.filter(({ email }) => isAllowed(settings.allowed)(email)),
        ),
      ),
      Effect.withSpan("plover.login.session"),
    );
  };

const withSettings = <Value>(
  found: (settings: LoginSettings) => Effect.Effect<Option.Option<Value>>,
): Effect.Effect<Option.Option<Value>> => {
  const matched = Option.match({ onNone: () => Effect.succeedNone, onSome: found });
  return loginSettings.pipe(Effect.flatMap(matched));
};

const personOf = (visitor: Visitor): Effect.Effect<Option.Option<SignedInPerson>> =>
  withSettings(sessionOf(visitor));

const answeredWith =
  (request: Request) =>
  (settings: LoginSettings): Effect.Effect<Option.Option<Response>> => {
    const { origin } = new URL(request.url);
    const { handler } = authFor(settings, origin);
    return Effect.promise(() => handler(request)).pipe(Effect.asSome);
  };

const answer = (request: Request): Effect.Effect<Option.Option<Response>> =>
  withSettings(answeredWith(request));

/**
 * @hime5 plover.serve-login.login-server
 * @internal
 */
export const loginServer: Option.Option<LoginServer> = Option.some({
  bound: loginSettings.pipe(Effect.map(Option.isSome)),
  personOf,
  answer,
});
