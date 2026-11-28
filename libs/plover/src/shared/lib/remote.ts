import { Command, Component, Query } from "@effect/ui";
import { Effect, Option, Predicate, Schema } from "effect";
import type { Context, Layer, Scope, Stream } from "effect";
import { Rpc } from "effect/rpc";
import type { RpcSchema } from "effect/rpc";

/** @internal */
export type Implementation<Value, Failure> = (
  args: unknown,
) => Effect.Effect<Value, Failure> | Stream.Stream<Value, Failure>;

/** @internal */
export interface RemoteService<Self, Value, Failure> extends Context.Service<
  Self,
  Implementation<Value, Failure>
> {
  readonly key: string;
  readonly args: Schema.Codec<unknown, unknown>;
  readonly success: Schema.Codec<Value, unknown>;
  readonly error: Schema.Codec<Failure, unknown>;
  readonly toLayer: <LE, LR>(
    build: Effect.Effect<Implementation<Value, Failure>, LE, LR>,
  ) => Layer.Layer<Self, LE, Exclude<LR, Scope.Scope>>;
}

/** @internal */
export type Shape = "effect" | "silent" | "stream";

const taggedError = Schema.TaggedError;

/** @internal */
export class UnsupportedService extends taggedError<
  UnsupportedService,
  { readonly brand: unique symbol }
>()(
  "UnsupportedService",
  { key: Schema.String, reason: Schema.String },
  { identifier: "UnsupportedService" },
) {}

/** @internal */
export type Payload = Schema.Codec<unknown, unknown>;

/** @internal */
export type EffectRpc<Value, Failure> = Rpc.Rpc<
  string,
  Payload,
  Schema.Codec<Value, unknown>,
  Schema.Codec<Failure, unknown>
>;

/** @internal */
export type StreamRpc<Value, Failure> = Rpc.Rpc<
  string,
  Payload,
  RpcSchema.Stream<Schema.Codec<Value, unknown>, Schema.Codec<Failure, unknown>>
>;

/** @internal */
export type SilentRpc<Failure> = Rpc.Rpc<
  string,
  Payload,
  typeof Schema.Void,
  Schema.Codec<Failure, unknown>
>;

/** @internal */
export const effectRpc = <Self, Value, Failure>(
  service: RemoteService<Self, Value, Failure>,
): EffectRpc<Value, Failure> =>
  Rpc.make(service.key, {
    payload: service.args,
    success: service.success,
    error: service.error,
  });

/** @internal */
export const streamRpc = <Self, Value, Failure>(
  service: RemoteService<Self, Value, Failure>,
): StreamRpc<Value, Failure> =>
  Rpc.make(service.key, {
    payload: service.args,
    success: service.success,
    error: service.error,
    stream: true,
  });

/** @internal */
export const silentRpc = <Self, Value, Failure>(
  service: RemoteService<Self, Value, Failure>,
): SilentRpc<Failure> => Rpc.make(service.key, { payload: service.args, error: service.error });

const isLive = (definition: unknown): boolean =>
  Predicate.hasProperty(definition, "live") && Predicate.isNotUndefined(definition.live);

const isStreamQuery = (service: unknown): boolean =>
  Predicate.hasProperty(service, Query.TypeId) && isLive(service[Query.TypeId]);

const isStreamCommand = (service: unknown): boolean =>
  Command.isDefinition(service) && service.stream;

const unsupported = (key: string, reason: string): Effect.Effect<never, UnsupportedService> =>
  Effect.fail(UnsupportedService.make({ key, reason }));

const unsupportedReason = (service: unknown): Option.Option<string> => {
  if (Predicate.hasProperty(service, Query.InfiniteTypeId)) {
    return Option.some("an infinite query has no RPC form yet");
  }
  if (!Predicate.hasProperty(service, Query.TypeId) && !Command.isDefinition(service)) {
    return Option.some("it is neither a Query nor a Command service");
  }
  return Option.none();
};

const supportedShape = <Self, Value, Failure>(
  service: RemoteService<Self, Value, Failure>,
): Shape => {
  if (isStreamQuery(service) || isStreamCommand(service)) {
    return "stream";
  }
  if (Predicate.hasProperty(service.success, Component.NoopSchemaTypeId)) {
    return "silent";
  }
  return "effect";
};

/** @internal */
export const shapeOf = <Self, Value, Failure>(
  service: RemoteService<Self, Value, Failure>,
): Effect.Effect<Shape, UnsupportedService> =>
  Option.match(unsupportedReason(service), {
    onNone: () => Effect.sync(() => supportedShape(service)),
    onSome: (reason) => unsupported(service.key, reason),
  });
