import { Array as Arr, Cause, Effect, Layer, Match, Option, Stream, pipe } from "effect";
import type { HttpRouter } from "effect/http";
import { RpcGroup, RpcSerialization, RpcServer } from "effect/rpc";
import type { Rpc } from "effect/rpc";

import { rpcPath } from "#/shared/config/index.ts";
import { effectRpc, shapeOf, silentRpc, streamRpc } from "#/shared/lib/remote.ts";
import type {
  EffectRpc,
  Implementation,
  RemoteService,
  Shape,
  SilentRpc,
  StreamRpc,
  UnsupportedService,
} from "#/shared/lib/remote.ts";
import type { Remote } from "#/shared/model/index.ts";
import { base, services } from "#/shared/remotes/index.ts";

import { sameOriginOnly } from "./same-origin.ts";

const INTERNAL = "Internal server error";

type Handler<Self> = Layer.Layer<Rpc.Handler<string>, never, Self>;

interface ServedAs<Group, Self> {
  readonly rpc: Group;
  readonly handler: Handler<Self>;
}

type Served = ServedAs<
  EffectRpc<unknown, unknown> | StreamRpc<unknown, unknown> | SilentRpc<unknown>,
  Remote
>;

const died = (cause: Cause.Cause<unknown>): Effect.Effect<never> =>
  Effect.logError("plover server implementation died", cause).pipe(
    Effect.andThen(Effect.die(INTERNAL)),
  );

const hideDefects = <Value, Failure>(
  effect: Effect.Effect<Value, Failure>,
): Effect.Effect<Value, Failure> => Effect.catchCauseIf(effect, Cause.hasDies, died);

const firstOf = <Value, Failure>(
  stream: Stream.Stream<Value, Failure>,
): Effect.Effect<Value, Failure> =>
  Stream.runHead(stream).pipe(
    Effect.flatMap(Option.match({ onNone: () => Effect.die(INTERNAL), onSome: Effect.succeed })),
  );

const asEffect = <Value, Failure>(
  result: Effect.Effect<Value, Failure> | Stream.Stream<Value, Failure>,
): Effect.Effect<Value, Failure> => {
  if (Stream.isStream(result)) {
    return firstOf(result);
  }
  return result;
};

const asStream = <Value, Failure>(
  result: Effect.Effect<Value, Failure> | Stream.Stream<Value, Failure>,
): Stream.Stream<Value, Failure> => {
  if (Stream.isStream(result)) {
    return result;
  }
  return Stream.fromEffect(result);
};

const streamDefects = <Failure>(cause: Cause.Cause<Failure>): Stream.Stream<never, Failure> =>
  cause.pipe(Effect.failCause, hideDefects, Stream.fromEffect);

const effectServed = <Self, Value, Failure>(
  service: RemoteService<Self, Value, Failure>,
): ServedAs<EffectRpc<Value, Failure>, Self> => {
  const rpc = effectRpc(service);
  const serve =
    (run: Implementation<Value, Failure>) =>
    (payload: unknown): Effect.Effect<Value, Failure> =>
      run(payload).pipe(asEffect, hideDefects);
  const handler = service.pipe(Effect.map(serve));
  return { rpc, handler: RpcGroup.make(rpc).toLayerHandler(service.key, handler) };
};

const streamServed = <Self, Value, Failure>(
  service: RemoteService<Self, Value, Failure>,
): ServedAs<StreamRpc<Value, Failure>, Self> => {
  const rpc = streamRpc(service);
  const serve =
    (run: Implementation<Value, Failure>) =>
    (payload: unknown): Stream.Stream<Value, Failure> =>
      run(payload).pipe(asStream, Stream.catchCause(streamDefects));
  const handler = service.pipe(Effect.map(serve));
  return { rpc, handler: RpcGroup.make(rpc).toLayerHandler(service.key, handler) };
};

const silentServed = <Self, Value, Failure>(
  service: RemoteService<Self, Value, Failure>,
): ServedAs<SilentRpc<Failure>, Self> => {
  const rpc = silentRpc(service);
  const serve =
    (run: Implementation<Value, Failure>) =>
    (payload: unknown): Effect.Effect<void, Failure> =>
      run(payload).pipe(asEffect, Effect.asVoid, hideDefects);
  const handler = service.pipe(Effect.map(serve));
  return { rpc, handler: RpcGroup.make(rpc).toLayerHandler(service.key, handler) };
};

const servedOf =
  (service: RemoteService<Remote, unknown, unknown>) =>
  (shape: Shape): Served =>
    Match.value(shape).pipe(
      Match.when("effect", () => effectServed(service)),
      Match.when("stream", () => streamServed(service)),
      Match.when("silent", () => silentServed(service)),
      Match.exhaustive,
    );

const handlersOf = (served: readonly Served[]): Handler<Remote> =>
  Layer.mergeAll(
    Layer.empty,
    ...pipe(
      served,
      Arr.map(({ handler }) => handler),
    ),
  );

const serverOf = (
  served: readonly Served[],
): Layer.Layer<never, never, HttpRouter.HttpRouter | Remote> => {
  const group = RpcGroup.make(
    ...pipe(
      served,
      Arr.map(({ rpc }) => rpc),
    ),
  );
  return RpcServer.layerHttp({ group, path: rpcPath(base), protocol: "http" }).pipe(
    Layer.provide(sameOriginOnly.layer),
    Layer.provide(handlersOf(served)),
    Layer.provide(RpcSerialization.layerNdjson),
  );
};

const serve = (
  service: RemoteService<Remote, unknown, unknown>,
): Effect.Effect<Served, UnsupportedService> =>
  shapeOf(service).pipe(Effect.map(servedOf(service)));

/** @internal */
export const rpcLayer: Layer.Layer<never, UnsupportedService, HttpRouter.HttpRouter | Remote> =
  Layer.unwrap(Effect.forEach(services, serve, { concurrency: 1 }).pipe(Effect.map(serverOf)));
