import { Principals } from "@r_masseater/plover-model/access";
import type { Principal } from "@r_masseater/plover-model/access";
import { Array as Arr, Data, Effect, Option, String as Str, pipe } from "effect";

import type { AccessSettings } from "./access-check.ts";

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
  "This app signs people in with plover, but its Worker lacks PLOVER_LOGIN_DB, PLOVER_LOGIN_MAIL, PLOVER_LOGIN_SECRET, PLOVER_LOGIN_EMAILS or PLOVER_LOGIN_FROM. Bind them with loginBindings() from @r_masseater/plover/stack.";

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
 * @hime5 plover.private-gate.dismissal
 * @internal
 */
export type Dismissal = Data.TaggedEnum<{
  Refuse: { readonly reason: string };
  SignIn: { readonly page: string };
}>;

/**
 * @hime5 plover.private-gate.dismissals
 * @internal
 */
export const Dismissals = Data.taggedEnum<Dismissal>();

/**
 * @hime5 plover.private-gate.arrival
 * @internal
 */
export interface Arrival {
  readonly path: string;
  readonly token: Option.Option<string>;
  readonly principal: Effect.Effect<Principal>;
}

/**
 * @hime5 plover.private-gate.login-gate
 * @internal
 */
export interface LoginGate {
  readonly page: string;
  readonly open: readonly string[];
  readonly bound: boolean;
}

/**
 * @hime5 plover.private-gate.gate
 * @internal
 */
export interface Gate {
  readonly access: Option.Option<AccessSettings>;
  readonly login: Option.Option<LoginGate>;
}

const isOpen =
  (path: string) =>
  ({ page, open }: LoginGate): boolean =>
    path === page ||
    pipe(
      open,
      Arr.some((prefix) => Str.startsWith(prefix)(path)),
    );

const admits =
  ({ login }: Gate) =>
  (principal: Principal): boolean =>
    Principals.guards.Owner(principal) && (principal.via !== "login" || Option.isSome(login));

const byLogin = ({ page, bound }: LoginGate): Dismissal => {
  if (bound) {
    return Dismissals.SignIn({ page });
  }
  return Dismissals.Refuse({ reason: NO_LOGIN_BINDINGS });
};

const byAccess = ({ token }: Arrival, { access }: Gate): Dismissal => {
  if (Option.isNone(access)) {
    return Dismissals.Refuse({ reason: UNGUARDED });
  }
  if (Option.isNone(token)) {
    return Dismissals.Refuse({ reason: MISSING });
  }
  return Dismissals.Refuse({ reason: REJECTED });
};

/** @internal */
export const dismissalOf = (
  arrival: Arrival,
  gate: Gate,
): Effect.Effect<Option.Option<Dismissal>> => {
  if (Option.exists(gate.login, isOpen(arrival.path))) {
    return Effect.succeedNone;
  }
  return arrival.principal.pipe(
    Effect.map((principal) => {
      if (admits(gate)(principal)) {
        return Option.none();
      }
      const refused = Option.match(gate.login, {
        onNone: () => byAccess(arrival, gate),
        onSome: byLogin,
      });
      return Option.some(refused);
    }),
  );
};
