import type { Effect, Option } from "effect";

/**
 * @hime5 plover.login-contract.signed-in-person
 * @internal
 */
export interface SignedInPerson {
  readonly user: string;
  readonly email: string;
}

/**
 * @hime5 plover.login-contract.visitor
 * @internal
 */
export interface Visitor {
  readonly headers: Headers;
  readonly origin: string;
}

/**
 * @hime5 plover.login-contract.login-server
 * @internal
 */
export interface LoginServer {
  readonly bound: Effect.Effect<boolean>;
  readonly personOf: (visitor: Visitor) => Effect.Effect<Option.Option<SignedInPerson>>;
  readonly answer: (request: Request) => Effect.Effect<Option.Option<Response>>;
}
