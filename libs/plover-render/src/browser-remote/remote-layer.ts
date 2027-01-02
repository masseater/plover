import type { Remote } from "@r_masseater/plover-model/app-definition";
import { rpcPath } from "@r_masseater/plover-model/framework-paths";
import {
  SERVICE_SHAPE,
  methodOf,
  shapeOf,
  streamRpc,
} from "@r_masseater/plover-model/remote-service";
import type {
  Implementation,
  RemoteService,
  Shape,
  UnsupportedService,
} from "@r_masseater/plover-model/remote-service";
import { Array as Arr, Effect, Layer, Stream, pipe } from "effect";
import { FetchHttpClient, HttpClient } from "effect/http";
import { RpcClient, RpcGroup, RpcSerialization } from "effect/rpc";
import type { RpcClientError } from "effect/rpc";

import { base, services } from "#/remotes/index.ts";

import { restRemoteLayer } from "./rest-remote.ts";
import { classified, statusChecked } from "./rpc-failures.ts";
import { cleared, emptyShelf } from "./single-flight.ts";
import type { Shelf } from "./single-flight.ts";

type Service<Self, Failure> = RemoteService<Self, unknown, Failure>;

/** @hime5 plover.remote-layer.transport */
type Transport = HttpClient.HttpClient | RpcClient.Protocol;

type Remoted<Self> = Layer.Layer<Self, never, Transport>;

const streamed =
  <Self, Failure>(shelf: Shelf, service: Service<Self, Failure>) =>
  (
    call: (
      key: string,
      args: unknown,
    ) => Stream.Stream<unknown, Failure | RpcClientError.RpcClientError>,
  ): Implementation<unknown, Failure> =>
  (args) => {
    const answers = call(service.key, args).pipe(classified(service.key));
    if (methodOf(service) !== "POST") {
      return answers;
    }
    return answers.pipe(Stream.onExit(() => cleared(shelf)));
  };

const streamLayer = <Self, Failure>(
  shelf: Shelf,
  service: Service<Self, Failure>,
): Remoted<Self> => {
  const group = service.pipe(streamRpc, RpcGroup.make);
  const client = RpcClient.make(group, { flatten: true });
  const implementation = client.pipe(Effect.map(streamed(shelf, service)));
  return service.toLayer(implementation);
};

const layerOf =
  <Self, Failure>(origin: string, shelf: Shelf, service: Service<Self, Failure>) =>
  (shape: Shape): Remoted<Self> => {
    if (shape === SERVICE_SHAPE.stream) {
      return streamLayer(shelf, service);
    }
    return restRemoteLayer({ origin, service, shape, shelf });
  };

const remoteOf =
  (origin: string, shelf: Shelf) =>
  <Self, Failure>(
    service: Service<Self, Failure>,
  ): Layer.Layer<Self, UnsupportedService, Transport> =>
    shapeOf(service).pipe(Effect.map(layerOf(origin, shelf, service)), Layer.unwrap);

const transportAt = (origin: string): Layer.Layer<Transport> => {
  const protocol = RpcClient.layerProtocolHttp({ url: `${origin}${rpcPath(base)}` });
  const checkedClient = Layer.effect(HttpClient.HttpClient)(
    HttpClient.HttpClient.pipe(Effect.map(statusChecked)),
  ).pipe(Layer.provide(FetchHttpClient.layer));
  return Layer.mergeAll(
    FetchHttpClient.layer,
    protocol.pipe(Layer.provide([checkedClient, RpcSerialization.layerNdjson])),
  );
};

/** @internal */
export const remoteLayerAt = (origin: string): Layer.Layer<Remote, UnsupportedService> => {
  const remotesOn = (shelf: Shelf): Layer.Layer<Remote, UnsupportedService, Transport> => {
    const layers = pipe(services, Arr.map(remoteOf(origin, shelf)));
    return Layer.mergeAll(Layer.empty, ...layers);
  };
  const remotes = Effect.sync(() => remotesOn(emptyShelf()));
  return Layer.unwrap(remotes).pipe(Layer.provide(transportAt(origin)));
};

/**
 * @hime5 plover.remote-layer.remote-layer
 * @internal
 */
export const remoteLayer: Layer.Layer<Remote, UnsupportedService> = remoteLayerAt("");
