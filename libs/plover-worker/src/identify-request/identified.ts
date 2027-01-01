import {
  CurrentClient,
  CurrentPrincipal,
  LOCAL_CLIENT,
  Principals,
  anonymous,
} from "@r_masseater/plover-model/access";
import type { Principal } from "@r_masseater/plover-model/access";
import { Effect, Option, pipe } from "effect";
import { HttpServerRequest } from "effect/http";

import type { SignedInPerson } from "#/login-contract/index.ts";
import { CLIENT_IP } from "#/worker-env/index.ts";

import { ACCESS_HEADER, accessSettings, accessVerified, remoteKeys } from "./access-check.ts";
import type { AccessSettings, KeysOf } from "./access-check.ts";
import { CurrentPerson, signedInPerson } from "./sign-in-page.ts";

/** @hime5 plover.identified.local-hosts */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** @hime5 plover.identified.unknown-client */
const UNKNOWN_CLIENT = "unknown";

/** @hime5 plover.identified.request */
type Request = HttpServerRequest.HttpServerRequest;

/**
 * @hime5 plover.identified.caller
 * @internal
 */
export interface Caller {
  readonly host: string;
  readonly token: Option.Option<string>;
  readonly person: Effect.Effect<Option.Option<SignedInPerson>>;
}

/**
 * @hime5 plover.identified.access
 * @internal
 */
export interface Access {
  readonly settings: Option.Option<AccessSettings>;
  readonly keysOf: KeysOf;
}

const hostOf = (request: Request): string => {
  if (URL.canParse(request.originalUrl)) {
    return new URL(request.originalUrl).host;
  }
  return request.headers["host"] ?? "";
};

const isLocal = (host: string): boolean => {
  const url = `http://${host}`;
  return URL.canParse(url) && LOCAL_HOSTS.has(new URL(url).hostname);
};

const throughAccess = ({ token }: Caller, { settings, keysOf }: Access): Effect.Effect<boolean> =>
  pipe(
    Option.zipWith(settings, token, (found, sent) => accessVerified(sent, found, keysOf)),
    Option.getOrElse(() => Effect.succeed(false)),
  );

const ownerOf = Option.match({
  onNone: () => anonymous,
  onSome: ({ user }: SignedInPerson) => Principals.cases.Owner.make({ via: "login", user }),
});

/** @internal */
export const principalOf = (caller: Caller, access: Access): Effect.Effect<Principal> => {
  if (isLocal(caller.host)) {
    return Effect.succeed(Principals.cases.Owner.make({ via: "local" }));
  }
  return throughAccess(caller, access).pipe(
    Effect.flatMap((verified) => {
      if (verified) {
        return Effect.succeed(Principals.cases.Owner.make({ via: "access" }));
      }
      return caller.person.pipe(Effect.map(ownerOf));
    }),
  );
};

/** @internal */
export const tokenOf = (request: Request): Option.Option<string> =>
  Option.fromNullishOr(request.headers[ACCESS_HEADER]);

const clientOf = (request: Request): string => {
  if (isLocal(hostOf(request))) {
    return LOCAL_CLIENT;
  }
  return request.headers[CLIENT_IP] ?? UNKNOWN_CLIENT;
};

/** @internal */
export const identified = <Success, Failure, Needs>(
  handle: Effect.Effect<Success, Failure, Needs>,
): Effect.Effect<Success, Failure, Needs | HttpServerRequest.HttpServerRequest> =>
  Effect.gen(function* identify() {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const person = yield* Effect.cached(signedInPerson(request));
    const caller = { host: hostOf(request), token: tokenOf(request), person };
    const principal = yield* accessSettings.pipe(
      Effect.flatMap((settings) => principalOf(caller, { settings, keysOf: remoteKeys })),
      Effect.withSpan("plover.principal"),
      Effect.cached,
    );
    return yield* handle.pipe(
      Effect.provideService(CurrentPerson, person),
      Effect.provideService(CurrentPrincipal, principal),
      Effect.provideService(CurrentClient, clientOf(request)),
    );
  });
