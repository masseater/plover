import { Effect, Option, Predicate, Schema, pipe } from "effect";
import type { Context, Layer, Scope, Stream } from "effect";
import { UrlParams } from "effect/http";
import type { HttpClientRequest, HttpMethod } from "effect/http";
import { Rpc } from "effect/rpc";
import type { RpcSchema } from "effect/rpc";
import { Command, Component, Query } from "effect/ui";

/** @internal */
export type Implementation<Value, Failure> = (
  args: unknown,
  cursor: Option.Option<unknown>,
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

/**
 * @hime5 plover.remote.shape
 * @internal
 */
export type Shape = "effect" | "infinite" | "silent" | "stream";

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

/**
 * @hime5 plover.remote.payload
 * @internal
 */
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
  if (!Predicate.hasProperty(service, Query.TypeId) && !Command.isDefinition(service)) {
    return Option.some("it is neither a Query nor a Command service");
  }
  return Option.none();
};

/** @internal */
export const supportedShape = (service: Readonly<{ success: unknown }>): Shape => {
  if (isStreamQuery(service) || isStreamCommand(service)) {
    return "stream";
  }
  if (Predicate.hasProperty(service, Query.InfiniteTypeId)) {
    return "infinite";
  }
  if (Predicate.hasProperty(service.success, Component.NoopSchemaTypeId)) {
    return "silent";
  }
  return "effect";
};

const isPlainQuery = (service: unknown): service is RemoteService<unknown, unknown, unknown> =>
  Predicate.hasProperty(service, Query.TypeId) &&
  Predicate.hasProperty(service, "key") &&
  Predicate.hasProperty(service, "args") &&
  Predicate.hasProperty(service, "success") &&
  supportedShape(service) === "effect";

/** @internal */
export const plainQueryOf = (
  service: unknown,
): Option.Option<RemoteService<unknown, unknown, unknown>> =>
  Option.liftPredicate(service, isPlainQuery);

/** @internal */
export const shapeOf = <Self, Value, Failure>(
  service: RemoteService<Self, Value, Failure>,
): Effect.Effect<Shape, UnsupportedService> =>
  service.pipe(
    unsupportedReason,
    Option.match({
      onNone: () => Effect.sync(() => supportedShape(service)),
      onSome: (reason) => unsupported(service.key, reason),
    }),
  );

/** @hime5 plover.remote.cursors */
const cursors = new WeakMap<object, Schema.Top>();

/** @internal */
export const rememberCursor = <Made>(made: Made, cursor: Schema.Top): Made => {
  if (Predicate.isObject(made) || Predicate.isFunction(made)) {
    cursors.set(made, cursor);
  }
  return made;
};

const isCodec = (value: unknown): value is Schema.Codec<unknown, unknown> => Schema.isSchema(value);

/** @internal */
export const cursorOf = (service: unknown): Option.Option<Schema.Codec<unknown, unknown>> => {
  if (!Predicate.isObject(service) && !Predicate.isFunction(service)) {
    return Option.none();
  }
  return Option.match(Option.fromNullishOr(cursors.get(service)), {
    onNone: () => cursorOf(Object.getPrototypeOf(service)),
    onSome: Option.liftPredicate(isCodec),
  });
};

/** @internal */
export type Method = Extract<HttpMethod.HttpMethod, "GET" | "POST">;

const fieldOf =
  (name: string) =>
  (value: unknown): Option.Option<unknown> => {
    if (Predicate.hasProperty(value, name)) {
      return Option.fromNullishOr(value[name]);
    }
    return Option.none();
  };

/** @internal */
export const methodOf = (service: unknown): Method => {
  if (Predicate.hasProperty(service, Query.TypeId)) {
    return "GET";
  }
  return "POST";
};

/** @internal */
export const answerOf = <Self, Value, Failure>(
  service: RemoteService<Self, Value, Failure>,
  shape: Shape,
): Schema.Codec<unknown, unknown> => {
  if (shape !== "infinite") {
    return service.success;
  }
  return pipe(
    Option.some(service.success),
    Option.flatMap(fieldOf("value")),
    Option.filter(isCodec),
    Option.getOrElse(() => service.success),
  );
};

/** @internal */
export const jsonOf = <Value>(schema: Schema.Codec<Value, unknown>): Schema.Codec<Value, string> =>
  Schema.toCodecJson(schema).pipe((codec) => Schema.fromJsonString(codec));

/** @internal */
export const jsonText =
  <Value>(schema: Schema.Codec<Value, unknown>) =>
  (value: Value): Effect.Effect<string> =>
    Schema.encodeEffect(jsonOf(schema))(value).pipe(Effect.orDie);

/**
 * @hime5 plover.remote.get-url-limit
 * @internal
 */
export const GET_URL_LIMIT = 8192;

/** @hime5 plover.remote.query-body */
const QueryBody = Schema.Struct({
  args: Schema.String,
  cursor: Schema.optionalKey(Schema.String),
});

/** @internal */
export const queryBodyOf = (args: string, cursor: Option.Option<string>): Effect.Effect<string> =>
  cursor.pipe(
    Option.match({
      onNone: () => ({ args }),
      onSome: (text) => ({ args, cursor: text }),
    }),
    jsonText(QueryBody),
  );

/** @internal */
export const readQueryBody = (
  text: string,
): Effect.Effect<typeof QueryBody.Type, Schema.SchemaError> =>
  Schema.decodeEffect(jsonOf(QueryBody))(text);

/** @internal */
export const tooLongForGet = (request: HttpClientRequest.HttpClientRequest): boolean =>
  request.url.length + UrlParams.toString(request.urlParams).length > GET_URL_LIMIT;
