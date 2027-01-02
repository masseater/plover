import {
  Array as Arr,
  Context,
  Effect,
  Option,
  Predicate,
  Record as Rec,
  Schema,
  Struct,
  pipe,
} from "effect";

import { accepted } from "#/accepted.ts";
import { holdsSecret, unredactable } from "#/data-class/index.ts";
import type { Limits } from "#/limits/index.ts";

/**
 * @hime5 plover.access.principals
 * @stability experimental
 */
export const Principals = Schema.TaggedUnion({
  Anonymous: {},
  Person: { user: Schema.String, email: Schema.String },
  Owner: {
    via: Schema.Literals(["access", "local", "login"]),
    user: Schema.optionalKey(Schema.String),
  },
});

/** @stability experimental */
export const principalSchema = (): typeof Principals => Principals;

/** @stability experimental */
export type Principal = typeof Principals.Type;

/** @stability experimental */
export type SignedIn = Exclude<Principal, { readonly _tag: "Anonymous" }>;

/**
 * @hime5 plover.access.anonymous
 * @internal
 */
export const anonymous: Principal = Principals.cases.Anonymous.make({});

const taggedError = Schema.TaggedError;

/**
 * @hime5 plover.access.verdict
 * @internal
 */
export const VERDICT = {
  allowed: "allowed",
  unauthenticated: "unauthenticated",
  forbidden: "forbidden",
} as const;

/** @stability experimental */
export type Verdict = keyof typeof VERDICT;

/**
 * @hime5 plover.access.access-policy
 * @stability experimental
 */
export interface AccessPolicy {
  readonly name: "public" | "authenticated" | "owner" | "policy";
  readonly verdict: (principal: Principal, args: unknown) => Verdict;
}

const signedIn = (principal: Principal): principal is SignedIn =>
  !Principals.guards.Anonymous(principal);

const whenSignedIn =
  (allows: (principal: SignedIn) => boolean) =>
  (principal: Principal): Verdict => {
    if (!signedIn(principal)) {
      return VERDICT.unauthenticated;
    }
    if (allows(principal)) {
      return VERDICT.allowed;
    }
    return VERDICT.forbidden;
  };

/** @hime5 plover.access.public */
const PUBLIC: AccessPolicy = { name: "public", verdict: () => VERDICT.allowed };

/** @hime5 plover.access.authenticated */
const AUTHENTICATED: AccessPolicy = {
  name: "authenticated",
  verdict: whenSignedIn(() => true),
};

/** @hime5 plover.access.owner */
const OWNER: AccessPolicy = {
  name: "owner",
  verdict: whenSignedIn(Principals.guards.Owner),
};

/** @stability experimental */
export const publicAccess = (): AccessPolicy => PUBLIC;

/** @stability experimental */
export const signedInAccess = (): AccessPolicy => AUTHENTICATED;

/** @stability experimental */
export const ownerAccess = (): AccessPolicy => OWNER;

/** @stability experimental */
export const accessPolicy = <Args>(
  reads: Schema.Codec<Args, unknown>,
  allows: (principal: SignedIn, args: Args) => boolean,
): AccessPolicy => ({
  name: "policy",
  verdict: (principal, args) =>
    whenSignedIn((shown) => Schema.is(reads)(args) && allows(shown, args))(principal),
});

/**
 * @internal
 */
export class AccessDenied extends taggedError<AccessDenied, { readonly brand: unique symbol }>()(
  "AccessDenied",
  { verdict: pipe(VERDICT, Struct.omit([VERDICT.allowed]), Schema.Enum) },
  { identifier: "AccessDenied" },
) {}

/**
 * @hime5 plover.access.current-principal
 * @internal
 */
export const CurrentPrincipal = Context.Reference<Effect.Effect<Principal>>(
  "plover/CurrentPrincipal",
  { defaultValue: () => Effect.succeed(anonymous) },
);

/**
 * @hime5 plover.access.authorized-principal
 * @internal
 */
export const AuthorizedPrincipal = Context.Reference<Option.Option<Principal>>(
  "plover/AuthorizedPrincipal",
  { defaultValue: Option.none },
);

/**
 * @hime5 plover.access.local-client
 * @internal
 */
export const LOCAL_CLIENT = "local";

/**
 * @hime5 plover.access.current-client
 * @internal
 */
export const CurrentClient = Context.Reference<string>("plover/CurrentClient", {
  defaultValue: () => LOCAL_CLIENT,
});

/** @hime5 plover.access.unauthorized */
const UNAUTHORIZED =
  "This server code reads the signed-in person, but its service is not behind an access policy that admits only signed-in people. Give the service signedInAccess(), ownerAccess() or accessPolicy(...).";

/**
 * @hime5 plover.access.authorized
 * @stability experimental
 */
export const authorized: Effect.Effect<SignedIn> = AuthorizedPrincipal.pipe(
  Effect.map(Option.filter(signedIn)),
  Effect.flatMap(Option.match({ onNone: () => Effect.die(UNAUTHORIZED), onSome: Effect.succeed })),
);

/** @hime5 plover.access.guards */
const guards = new WeakMap<object, Guarded>();

/**
 * @hime5 plover.access.guarded
 * @internal
 */
export interface Guarded {
  readonly access: AccessPolicy;
  readonly limits?: Limits | undefined;
  readonly maxItems?: number | undefined;
}

const rememberGuard = <Made>(made: Made, guard: Guarded): Made => {
  if (Predicate.isObject(made) || Predicate.isFunction(made)) {
    guards.set(made, guard);
  }
  return made;
};

/**
 * @hime5 plover.access.shared
 * @internal
 */
export interface Shared {
  readonly success?: unknown;
  readonly error?: unknown;
  readonly page?: unknown;
}

const sharedSecret = ({ success, error, page }: Shared): Option.Option<string> =>
  pipe(
    Rec.toEntries({ success, error, page }),
    Arr.findFirst(([, schema]) => Schema.isSchema(schema) && holdsSecret(schema)),
    Option.map(([name]) => name),
  );

const refusedDeclaration = (options: Shared): Option.Option<string> =>
  pipe(
    sharedSecret(options),
    Option.map(
      (name) =>
        `sends a secret field in its ${name} to the browser. Keep secret values on the server and send only what the page shows.`,
    ),
    Option.orElse(() =>
      pipe(
        Option.liftPredicate(options.error, Schema.isSchema),
        Option.filter(unredactable),
        Option.as(
          "has a pii field in its error whose schema refuses the text [REDACTED], so the browser could not read the failure. Make the field piiStringSchema() or leave it out of the error.",
        ),
      ),
    ),
  );

/** @internal */
export const guarded =
  <Options extends Shared>(made: (key: unknown, options: Options) => unknown) =>
  (key: unknown, options: Options & Guarded): unknown => {
    const service = made(key, options);
    const refusal = pipe(
      refusedDeclaration(options),
      Option.map((reason) => `${String(key)} ${reason}`),
    );
    return rememberGuard(accepted(service, refusal), options);
  };

/** @internal */
export const guardOf = (service: unknown): Option.Option<Guarded> => {
  if (!Predicate.isObject(service) && !Predicate.isFunction(service)) {
    return Option.none();
  }
  return Option.match(Option.fromUndefinedOr(guards.get(service)), {
    onNone: () => guardOf(Object.getPrototypeOf(service)),
    onSome: Option.some,
  });
};
