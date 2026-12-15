import { Array as Arr, Data, Effect, Option, String as Str, pipe } from "effect";
import type { HttpServerRequest } from "effect/http";

import { accessVerified } from "./access-check.ts";
import type { AccessSettings, KeysOf } from "./access-check.ts";

/** @hime5 plover.private-gate.local-hosts */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * @hime5 plover.private-gate.unguarded
 * @internal
 */
export const UNGUARDED =
  "This app is private, but nothing guards it. Put a Cloudflare Access application in front of it and bind ACCESS_TEAM_DOMAIN and ACCESS_AUDIENCE, or give pages() a login page and bind the PLOVER_LOGIN_* settings.";

/**
 * @hime5 plover.private-gate.no-login-bindings
 * @internal
 */
export const NO_LOGIN_BINDINGS =
  "This app signs people in with plover, but its Worker lacks PLOVER_LOGIN_DB, PLOVER_LOGIN_MAIL, PLOVER_LOGIN_SECRET, PLOVER_LOGIN_EMAILS or PLOVER_LOGIN_FROM. Bind them with login() from @masseater.dev/plover/stack.";

/**
 * @hime5 plover.private-gate.rejected
 * @internal
 */
export const REJECTED = "The Cloudflare Access token of this request is not valid for this app.";

/**
 * @hime5 plover.private-gate.missing
 * @internal
 */
export const MISSING = "This app is private. Open it through Cloudflare Access.";

/**
 * @hime5 plover.private-gate.verdict
 * @internal
 */
export type GateVerdict = Data.TaggedEnum<{
  Pass: { readonly via: "local" | "open" | "access" | "login" };
  Refuse: { readonly reason: string };
  SignIn: { readonly page: string };
}>;

/**
 * @hime5 plover.private-gate.verdicts
 * @internal
 */
export const Verdicts = Data.taggedEnum<GateVerdict>();

/**
 * @hime5 plover.private-gate.arrival
 * @internal
 */
export interface Arrival {
  readonly host: string;
  readonly path: string;
  readonly token: Option.Option<string>;
}

/**
 * @hime5 plover.private-gate.login-gate
 * @internal
 */
export interface LoginGate {
  readonly page: string;
  readonly open: readonly string[];
  readonly signedIn: Option.Option<Effect.Effect<boolean>>;
}

/**
 * @hime5 plover.private-gate.gate
 * @internal
 */
export interface Gate {
  readonly access: Option.Option<AccessSettings>;
  readonly login: Option.Option<LoginGate>;
  readonly keysOf: KeysOf;
}

/** @internal */
export const arrivalHost = (request: HttpServerRequest.HttpServerRequest): string => {
  if (URL.canParse(request.originalUrl)) {
    return new URL(request.originalUrl).host;
  }
  return request.headers["host"] ?? "";
};

/** @internal */
export const isLocal = (host: string): boolean => {
  const url = `http://${host}`;
  return URL.canParse(url) && LOCAL_HOSTS.has(new URL(url).hostname);
};

const isOpen =
  (path: string) =>
  ({ page, open }: LoginGate): boolean =>
    path === page ||
    pipe(
      open,
      Arr.some((prefix) => Str.startsWith(prefix)(path)),
    );

const throughAccess = (
  { token }: Arrival,
  { access, keysOf }: Gate,
): Effect.Effect<Option.Option<boolean>> =>
  pipe(
    Option.zipWith(access, token, (settings, found) => accessVerified(found, settings, keysOf)),
    Effect.transposeOption,
  );

const byLogin = (login: LoginGate): Effect.Effect<GateVerdict> =>
  Option.match(login.signedIn, {
    onNone: () => Effect.succeed(Verdicts.Refuse({ reason: NO_LOGIN_BINDINGS })),
    onSome: (signedIn) =>
      signedIn.pipe(
        Effect.map((passed) => {
          if (passed) {
            return Verdicts.Pass({ via: "login" });
          }
          return Verdicts.SignIn({ page: login.page });
        }),
      ),
  });

const withoutLogin = (
  arrival: Arrival,
  gate: Gate,
  accessed: Option.Option<boolean>,
): GateVerdict => {
  if (Option.isNone(gate.access)) {
    return Verdicts.Refuse({ reason: UNGUARDED });
  }
  if (Option.isNone(arrival.token)) {
    return Verdicts.Refuse({ reason: MISSING });
  }
  if (Option.contains(accessed, true)) {
    return Verdicts.Pass({ via: "access" });
  }
  return Verdicts.Refuse({ reason: REJECTED });
};

/** @internal */
export const verdictOf = (arrival: Arrival, gate: Gate): Effect.Effect<GateVerdict> => {
  if (isLocal(arrival.host)) {
    return Effect.succeed(Verdicts.Pass({ via: "local" }));
  }
  if (Option.exists(gate.login, isOpen(arrival.path))) {
    return Effect.succeed(Verdicts.Pass({ via: "open" }));
  }
  return throughAccess(arrival, gate).pipe(
    Effect.flatMap((accessed) => {
      if (Option.contains(accessed, true)) {
        return Effect.succeed(Verdicts.Pass({ via: "access" }));
      }
      return Option.match(gate.login, {
        onNone: () => Effect.succeed(withoutLogin(arrival, gate, accessed)),
        onSome: byLogin,
      });
    }),
  );
};
