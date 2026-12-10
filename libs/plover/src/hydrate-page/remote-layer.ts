import { Array as Arr, Effect, Layer, MutableHashMap, Predicate, Stream, pipe } from "effect";
import { FetchHttpClient } from "effect/http";
import type { HttpClient } from "effect/http";
import { RpcClient, RpcGroup, RpcSerialization } from "effect/rpc";
import type { RpcClientError } from "effect/rpc";

import { rpcPath } from "#/config/index.ts";
import type { Remote } from "#/model/index.ts";
import { shapeOf, streamRpc } from "#/remote.ts";
import type { Implementation, RemoteService, Shape, UnsupportedService } from "#/remote.ts";
import { base, services } from "#/remotes/index.ts";

import { restLayer } from "./rest-remote.ts";
import type { Shelf } from "./single-flight.ts";

type Service<Self, Failure> = RemoteService<Self, unknown, Failure>;

/** @hime5 plover.remote-layer.transport */
type Transport = HttpClient.HttpClient | RpcClient.Protocol;

type Remoted<Self> = Layer.Layer<Self, never, Transport>;

const isTransportError = (cause: unknown): cause is RpcClientError.RpcClientError =>
  Predicate.isTagged(cause, "RpcClientError");

const streamed =
  <Self, Failure>(service: Service<Self, Failure>) =>
  (
    call: (
      key: string,
      args: unknown,
    ) => Stream.Stream<unknown, Failure | RpcClientError.RpcClientError>,
  ): Implementation<unknown, Failure> =>
  (args) =>
    call(service.key, args).pipe(Stream.catchIf(isTransportError, Stream.die));

const streamLayer = <Self, Failure>(service: Service<Self, Failure>): Remoted<Self> => {
  const group = service.pipe(streamRpc, RpcGroup.make);
  const client = RpcClient.make(group, { flatten: true });
  const implementation = client.pipe(Effect.map(streamed(service)));
  return service.toLayer(implementation);
};

const layerOf =
  <Self, Failure>(origin: string, shelf: Shelf, service: Service<Self, Failure>) =>
  (shape: Shape): Remoted<Self> => {
    if (shape === "stream") {
      return streamLayer(service);
    }
    return restLayer({ origin, service, shape, shelf });
  };

const remoteOf =
  (origin: string, shelf: Shelf) =>
  <Self, Failure>(
    service: Service<Self, Failure>,
  ): Layer.Layer<Self, UnsupportedService, Transport> =>
    shapeOf(service).pipe(Effect.map(layerOf(origin, shelf, service)), Layer.unwrap);

const transportAt = (origin: string): Layer.Layer<Transport> => {
  const protocol = RpcClient.layerProtocolHttp({ url: `${origin}${rpcPath(base)}` });
  return Layer.mergeAll(
    FetchHttpClient.layer,
    protocol.pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson])),
  );
};

/** @internal */
export const remoteLayerAt = (origin: string): Layer.Layer<Remote, UnsupportedService> => {
  const remotesOn = (shelf: Shelf): Layer.Layer<Remote, UnsupportedService, Transport> => {
    const layers = pipe(services, Arr.map(remoteOf(origin, shelf)));
    return Layer.mergeAll(Layer.empty, ...layers);
  };
  const remotes = Effect.sync(() => remotesOn(MutableHashMap.empty()));
  return Layer.unwrap(remotes).pipe(Layer.provide(transportAt(origin)));
};

/**
 * @hime5 plover.remote-layer.remote-layer
 * @internal
 */
export const remoteLayer: Layer.Layer<Remote, UnsupportedService> = remoteLayerAt("");
