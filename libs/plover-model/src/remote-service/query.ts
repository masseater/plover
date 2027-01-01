import type { Duration, Option, Schema } from "effect";
import type { Reactivity } from "effect/reactivity";
import { Query as EffectQuery } from "effect/ui";

import { guarded } from "#/access/index.ts";
import type { AccessPolicy, Guarded } from "#/access/index.ts";
import type { Limits, StreamLimits } from "#/limits/index.ts";

import { keyed } from "./keyed.ts";
import type { NoArgs } from "./keyed.ts";
import { rememberCursor, rememberItemKey } from "./remote.ts";

/**
 * @internal
 */
export type ItemsBound<Success extends EffectQuery.Service.NoServices> =
  Success["Type"] extends readonly unknown[]
    ? { readonly maxItems: number }
    : { readonly maxItems?: never };

type OptionsOf<Made> = Made extends (key: unknown, options: infer Options) => unknown
  ? Options & Guarded
  : never;

/** @stability experimental */
export function queryService<Self>(): <
  const Args extends
    | EffectQuery.Service.NoServices
    | Readonly<Record<string, EffectQuery.Service.NoServices>> = NoArgs,
  Success extends EffectQuery.Service.NoServices = never,
  Error extends EffectQuery.Service.NoServices = Schema.Never,
>(
  options: {
    readonly args?: Args | undefined;
    readonly access: AccessPolicy;
    readonly limits?: Limits | undefined;
    readonly success: Success;
    readonly error?: Error | undefined;
    readonly staleTime: Duration.Input;
    readonly idleTimeToLive?: Duration.Input | undefined;
    readonly refetchInterval?:
      | EffectQuery.RefetchInterval<
          EffectQuery.Service.ArgsSchema<Args>["Type"],
          Success["Type"],
          Error["Type"]
        >
      | undefined;
    readonly tags?: readonly EffectQuery.Tag[] | undefined;
    readonly persist?: boolean | undefined;
    readonly reactivityKeys?:
      | ((args: EffectQuery.Service.ArgsSchema<Args>["Type"]) => Reactivity.KeysInput)
      | undefined;
  } & ItemsBound<Success>,
) => EffectQuery.Service<Self, string, EffectQuery.Service.ArgsSchema<Args>, Success, Error>;
export function queryService<Self>(): (...given: readonly never[]) => unknown {
  return guarded(keyed("queryService", EffectQuery.Service<Self>()));
}

/** @stability experimental */
export function infiniteQueryService<Self>(): <
  const Args extends
    | EffectQuery.Service.NoServices
    | Readonly<Record<string, EffectQuery.Service.NoServices>> = NoArgs,
  PageSchema extends EffectQuery.Service.NoServices = never,
  Item = unknown,
  CursorSchema extends EffectQuery.Service.NoServices = never,
  Error extends EffectQuery.Service.NoServices = Schema.Never,
>(options: {
  readonly args?: Args | undefined;
  readonly access: AccessPolicy;
  readonly limits?: Limits | undefined;
  readonly page: PageSchema;
  readonly items: (page: PageSchema["Type"]) => readonly Item[];
  readonly key: (item: NoInfer<Item>) => string;
  readonly error?: Error | undefined;
  readonly cursor: CursorSchema;
  readonly next: (
    lastPage: PageSchema["Type"],
    allPages: readonly [PageSchema["Type"], ...PageSchema["Type"][]],
  ) => Option.Option<CursorSchema["Type"]>;
  readonly staleTime: Duration.Input;
  readonly idleTimeToLive?: Duration.Input | undefined;
  readonly refetchInterval?:
    | EffectQuery.RefetchInterval<
        EffectQuery.Service.ArgsSchema<Args>["Type"],
        readonly PageSchema["Type"][],
        Error["Type"]
      >
    | undefined;
  readonly tags?: readonly EffectQuery.Tag[] | undefined;
  readonly persist?: boolean | undefined;
  readonly reactivityKeys?:
    | ((args: EffectQuery.Service.ArgsSchema<Args>["Type"]) => Reactivity.KeysInput)
    | undefined;
}) => EffectQuery.InfiniteService<
  Self,
  string,
  EffectQuery.Service.ArgsSchema<Args>,
  PageSchema,
  Item,
  CursorSchema,
  Error
>;
export function infiniteQueryService<Self>(): (...given: readonly never[]) => unknown {
  const made = keyed("infiniteQueryService", EffectQuery.InfiniteService<Self>());
  return guarded((key: unknown, options: OptionsOf<typeof made>): unknown =>
    rememberItemKey(rememberCursor(made(key, options), options.cursor), options.key),
  );
}

/** @stability experimental */
export function streamQueryService<Self>(): <
  const Args extends
    | EffectQuery.Service.NoServices
    | Readonly<Record<string, EffectQuery.Service.NoServices>> = NoArgs,
  Success extends EffectQuery.Service.NoServices = never,
  Error extends EffectQuery.Service.NoServices = Schema.Never,
>(options: {
  readonly args?: Args | undefined;
  readonly access: AccessPolicy;
  readonly limits?: StreamLimits | undefined;
  readonly success: Success;
  readonly error?: Error | undefined;
  readonly idleTimeToLive?: Duration.Input | undefined;
  readonly tags?: readonly EffectQuery.Tag[] | undefined;
  readonly reactivityKeys?:
    | ((args: EffectQuery.Service.ArgsSchema<Args>["Type"]) => Reactivity.KeysInput)
    | undefined;
  readonly staleTime?: never;
  readonly refetchInterval?: never;
  readonly persist?: never;
}) => EffectQuery.StreamService<Self, string, EffectQuery.Service.ArgsSchema<Args>, Success, Error>;
export function streamQueryService<Self>(): (...given: readonly never[]) => unknown {
  return guarded(keyed("streamQueryService", EffectQuery.StreamService<Self>()));
}
