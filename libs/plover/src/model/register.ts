import type { Context, Layer } from "effect";

/** @hime5 plover.register.registration */
export interface Registration {
  readonly remote: Context.Key<unknown, unknown>;
  readonly server: Layer.Any;
}

/** @stability experimental */
export interface Register extends Partial<Registration> {}

/** @stability experimental */
export type Registered<Key extends keyof Registration> =
  Register extends Readonly<Record<Key, infer Value>> ? Value : never;

/**
 * @hime5 plover.register.remote
 * @stability experimental
 */
export type Remote = Context.Service.Identifier<Registered<"remote">>;

/**
 * @hime5 plover.register.server-layer
 * @stability experimental
 */
export type ServerLayer = Registered<"server">;

/**
 * @hime5 plover.register.server-out
 * @stability experimental
 */
export type ServerOut = Layer.Success<ServerLayer>;

/**
 * @hime5 plover.register.server-in
 * @stability experimental
 */
export type ServerIn = Layer.Services<ServerLayer>;

/**
 * @hime5 plover.register.needs
 * @stability experimental
 */
export type Needs = Exclude<ServerIn | Remote, Exclude<ServerOut, ServerIn>>;
