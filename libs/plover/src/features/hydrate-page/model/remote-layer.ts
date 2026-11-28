import { Array as Arr, Effect, Layer, Match, Predicate, Stream, pipe } from "effect";
import { FetchHttpClient } from "effect/http";
import { RpcClient, RpcGroup, RpcSerialization } from "effect/rpc";
import type { RpcClientError } from "effect/rpc";

import { rpcPath } from "#/shared/config/index.ts";
import { effectRpc, shapeOf, silentRpc, streamRpc } from "#/shared/lib/remote.ts";
import type { EffectRpc, RemoteService, Shape, UnsupportedService } from "#/shared/lib/remote.ts";
import type { Remote } from "#/shared/model/index.ts";
import { base, services } from "#/shared/remotes/index.ts";

type Remoted<Self> = Layer.Layer<Self, never, RpcClient.Protocol>;

const isTransportError = (cause: unknown): cause is RpcClientError.RpcClientError =>
  Predicate.isTagged(cause, "RpcClientError");

const unaryLayer = <Self, Value, Failure, Success extends Value>(
  service: RemoteService<Self, Value, Failure>,
  rpc: EffectRpc<Success, Failure>,
): Remoted<Self> =>
  service.toLayer(
    RpcClient.make(RpcGroup.make(rpc), { flatten: true }).pipe(
      Effect.map(
        (call) =>
          (args: unknown): Effect.Effect<Success, Failure> =>
            call(service.key, args).pipe(Effect.catchIf(isTransportError, Effect.die)),
      ),
    ),
  );

const streamLayer = <Self, Value, Failure>(
  service: RemoteService<Self, Value, Failure>,
): Remoted<Self> => {
  const group = service.pipe(streamRpc, RpcGroup.make);
  const client = RpcClient.make(group, { flatten: true });
  return service.toLayer(
    client.pipe(
      Effect.map(
        (call) =>
          (args: unknown): Stream.Stream<Value, Failure> =>
            call(service.key, args).pipe(Stream.catchIf(isTransportError, Stream.die)),
      ),
    ),
  );
};

const layerOf =
  <Self, Failure>(service: RemoteService<Self, unknown, Failure>) =>
  (shape: Shape): Remoted<Self> =>
    Match.value(shape).pipe(
      Match.when("effect", () => unaryLayer(service, effectRpc(service))),
      Match.when("stream", () => streamLayer(service)),
      Match.when("silent", () => unaryLayer(service, silentRpc(service))),
      Match.exhaustive,
    );

const remoteOf = <Self, Failure>(
  service: RemoteService<Self, unknown, Failure>,
): Layer.Layer<Self, UnsupportedService, RpcClient.Protocol> =>
  shapeOf(service).pipe(Effect.map(layerOf(service)), Layer.unwrap);

const protocolLayer = RpcClient.layerProtocolHttp({ url: rpcPath(base) }).pipe(
  Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson]),
);

/** @internal */
export const remoteLayer: Layer.Layer<Remote, UnsupportedService> = Layer.mergeAll(
  Layer.empty,
  ...pipe(services, Arr.map(remoteOf)),
).pipe(Layer.provide(protocolLayer));
