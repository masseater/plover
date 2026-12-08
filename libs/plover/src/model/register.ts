import type { Context, Layer } from "effect";

export interface Registration {
  readonly remote: Context.Key<unknown, unknown>;
  readonly server: Layer.Any;
}

/** @stability experimental */
export interface Register extends Partial<Registration> {}

/** @stability experimental */
export type Registered<Key extends keyof Registration> =
  Register extends Readonly<Record<Key, infer Value>> ? Value : never;

/** @stability experimental */
export type Remote = Context.Service.Identifier<Registered<"remote">>;

/** @stability experimental */
export type ServerLayer = Registered<"server">;

/** @stability experimental */
export type ServerOut = Layer.Success<ServerLayer>;

/** @stability experimental */
export type ServerIn = Layer.Services<ServerLayer>;

/** @stability experimental */
export type Needs = Exclude<ServerIn | Remote, Exclude<ServerOut, ServerIn>>;
