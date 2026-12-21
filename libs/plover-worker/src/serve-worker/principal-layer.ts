import {
  CurrentClient,
  CurrentPrincipal,
  LOCAL_CLIENT,
  Principals,
  anonymous,
} from "@r_masseater/plover-model/access.ts";
import type { Principal } from "@r_masseater/plover-model/access.ts";
import { Effect, Option, pipe } from "effect";
import type { Layer } from "effect";
import { HttpRouter, HttpServerRequest } from "effect/http";

import { ACCESS_HEADER, accessSettings, accessVerified, remoteKeys } from "./access-check.ts";
import { isAllowed, loginSettings } from "./login-auth.ts";
import type { LoginSettings } from "./login-auth.ts";
import { arrivalHost, isLocal } from "./private-gate.ts";
import { requestUrl, sessionEmail } from "./sign-in-page.ts";

/** @hime5 plover.principal-layer.request */
type Request = HttpServerRequest.HttpServerRequest;

const throughAccess = (request: Request): Effect.Effect<boolean> =>
  accessSettings.pipe(
    Effect.flatMap((settings) =>
      pipe(
        Option.zipWith(
          settings,
          Option.fromNullishOr(request.headers[ACCESS_HEADER]),
          (found, token) => accessVerified(token, found, remoteKeys),
        ),
        Option.getOrElse(() => Effect.succeed(false)),
      ),
    ),
  );

const personOf =
  (settings: LoginSettings) =>
  (email: string): Principal => {
    if (isAllowed(settings.allowed)(email)) {
      return Principals.cases.Owner.make({ via: "login" });
    }
    return Principals.cases.Person.make({ email });
  };

const principalFrom = (settings: LoginSettings): ((email: Option.Option<string>) => Principal) =>
  Option.match({ onNone: () => anonymous, onSome: personOf(settings) });

const sessionOf =
  (request: Request) =>
  (settings: LoginSettings): Effect.Effect<Principal> =>
    requestUrl(request).pipe(
      Effect.flatMap((url) => sessionEmail(request, url)(settings)),
      Effect.map(principalFrom(settings)),
    );

const loginOf = (
  request: Request,
): ((settings: Option.Option<LoginSettings>) => Effect.Effect<Principal>) =>
  Option.match({ onNone: () => Effect.succeed(anonymous), onSome: sessionOf(request) });

const throughLogin = (request: Request): Effect.Effect<Principal> =>
  loginSettings.pipe(Effect.flatMap(loginOf(request)));

/** @hime5 plover.principal-layer.client-ip */
const CLIENT_IP = "cf-connecting-ip";

/** @hime5 plover.principal-layer.unknown-client */
const UNKNOWN_CLIENT = "unknown";

const clientOf = (request: Request): string => {
  if (isLocal(arrivalHost(request))) {
    return LOCAL_CLIENT;
  }
  return request.headers[CLIENT_IP] ?? UNKNOWN_CLIENT;
};

const principalOf = (request: Request): Effect.Effect<Principal> =>
  Effect.gen(function* resolve() {
    if (isLocal(arrivalHost(request))) {
      return Principals.cases.Owner.make({ via: "local" });
    }
    const accessed = yield* throughAccess(request);
    if (accessed) {
      return Principals.cases.Owner.make({ via: "access" });
    }
    return yield* throughLogin(request);
  }).pipe(Effect.withSpan("plover.principal"));

/**
 * @hime5 plover.principal-layer.principal-layer
 * @internal
 */
export const principalLayer: Layer.Layer<never, never, HttpRouter.HttpRouter> =
  HttpRouter.middleware(
    (effect) =>
      HttpServerRequest.HttpServerRequest.pipe(
        Effect.flatMap((request) =>
          Effect.provideServiceEffect(
            effect,
            CurrentPrincipal,
            Effect.cached(principalOf(request)),
          ).pipe(Effect.provideService(CurrentClient, clientOf(request))),
        ),
      ),
    { global: true },
  );
