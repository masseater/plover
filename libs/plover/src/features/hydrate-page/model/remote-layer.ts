import {
  Array as Arr,
  Effect,
  Layer,
  MutableHashMap,
  Option,
  Predicate,
  Schema,
  Stream,
  pipe,
} from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import type { HttpClientResponse } from "effect/http";
import { RpcClient, RpcGroup, RpcSerialization } from "effect/rpc";
import type { RpcClientError } from "effect/rpc";

import { apiPath, rpcPath } from "#/shared/config/index.ts";
import { Refreshed, targetsOf } from "#/shared/lib/refresh.ts";
import {
  answerOf,
  cursorOf,
  jsonOf,
  jsonText,
  methodOf,
  shapeOf,
  streamRpc,
} from "#/shared/lib/remote.ts";
import type {
  Implementation,
  RemoteService,
  Shape,
  UnsupportedService,
} from "#/shared/lib/remote.ts";
import type { Remote } from "#/shared/model/index.ts";
import { base, services } from "#/shared/remotes/index.ts";

import { executed } from "./retry.ts";
import { refreshHeader, shelved, slotOf, taken, withRefresh } from "./single-flight.ts";
import type { Shelf } from "./single-flight.ts";

const JSON_TYPE = "application/json";
const EMPTY = 204;
const REJECTED = 422;
const SUCCESS = 200;
const REDIRECTION = 300;

type Service<Self, Failure> = RemoteService<Self, unknown, Failure>;

type Answer = HttpClientResponse.HttpClientResponse;

type Transport = HttpClient.HttpClient | RpcClient.Protocol;

type Remoted<Self> = Layer.Layer<Self, never, Transport>;

type Param = readonly [string, string];

interface Call {
  readonly args: unknown;
  readonly cursor: Option.Option<unknown>;
}

const isTransportError = (cause: unknown): cause is RpcClientError.RpcClientError =>
  Predicate.isTagged(cause, "RpcClientError");

const decodedWith =
  <Value>(schema: Schema.Codec<Value, unknown>) =>
  (text: string): Effect.Effect<Value> =>
    Schema.decodeEffect(jsonOf(schema))(text).pipe(Effect.orDie);

const cursorParam = (
  schema: Schema.Codec<unknown, unknown>,
  value: unknown,
): Effect.Effect<Param> =>
  jsonText(schema)(value).pipe(Effect.map((text) => ["cursor", text] as const));

const cursorParams = <Self, Failure>(
  service: Service<Self, Failure>,
  cursor: Option.Option<unknown>,
): Effect.Effect<readonly Param[]> =>
  service.pipe(
    cursorOf,
    Option.zipWith(cursor, cursorParam),
    Option.match({
      onNone: () => Effect.succeed([]),
      onSome: Effect.map((param) => [param]),
    }),
  );

const urlOf = <Self, Failure>(origin: string, service: Service<Self, Failure>): string =>
  `${origin}${apiPath(base)}${service.key}`;

const getOf =
  (url: string) =>
  (params: readonly Param[]): HttpClientRequest.HttpClientRequest =>
    HttpClientRequest.get(url, { urlParams: params });

const postOf =
  (url: string) =>
  (text: string): HttpClientRequest.HttpClientRequest =>
    HttpClientRequest.post(url).pipe(HttpClientRequest.bodyText(text, JSON_TYPE));

const requestOf =
  <Self, Failure>(origin: string, service: Service<Self, Failure>) =>
  ({ args, cursor }: Call): Effect.Effect<HttpClientRequest.HttpClientRequest> => {
    const url = urlOf(origin, service);
    const body = jsonText(service.args)(args);
    if (methodOf(service) === "POST") {
      return body.pipe(Effect.map(postOf(url)));
    }
    const params = Effect.all([body, cursorParams(service, cursor)], { concurrency: 1 });
    return params.pipe(Effect.map(([text, more]) => getOf(url)([["args", text], ...more])));
  };

const rejected =
  <Self, Failure>(service: Service<Self, Failure>) =>
  (text: string): Effect.Effect<never, Failure> =>
    decodedWith(service.error)(text).pipe(Effect.flatMap(Effect.fail));

const isSuccess = (status: number): boolean => status >= SUCCESS && status < REDIRECTION;

const answered =
  <Self, Failure>(service: Service<Self, Failure>, shape: Shape) =>
  (answer: Answer): Effect.Effect<unknown, Failure> => {
    const text = answer.text.pipe(Effect.orDie);
    if (answer.status === EMPTY) {
      return Effect.void;
    }
    if (answer.status === REJECTED) {
      return text.pipe(Effect.flatMap(rejected(service)));
    }
    if (!isSuccess(answer.status)) {
      return text.pipe(Effect.flatMap(Effect.die));
    }
    const decode = decodedWith(answerOf(service, shape));
    return text.pipe(Effect.flatMap(decode));
  };

interface Endpoint<Self, Failure> {
  readonly origin: string;
  readonly service: Service<Self, Failure>;
  readonly shape: Shape;
  readonly shelf: Shelf;
}

const unwrapped =
  <Self, Failure>({ service, shape, shelf }: Endpoint<Self, Failure>) =>
  (answer: Answer): Effect.Effect<unknown, Failure> => {
    if (answer.status !== SUCCESS) {
      return answered(service, shape)(answer);
    }
    const value = (text: string): Effect.Effect<unknown> => {
      if (shape === "silent") {
        return Effect.void;
      }
      return decodedWith(answerOf(service, shape))(text);
    };
    return answer.text.pipe(
      Effect.orDie,
      Effect.flatMap(decodedWith(Refreshed)),
      Effect.tap(({ refreshed }) => shelved(shelf)(refreshed)),
      Effect.flatMap((envelope) => value(envelope.value)),
    );
  };

const sent =
  <Self, Failure>(endpoint: Endpoint<Self, Failure>, client: HttpClient.HttpClient) =>
  (call: Call): Effect.Effect<unknown, Failure> =>
    requestOf(
      endpoint.origin,
      endpoint.service,
    )(call).pipe(
      Effect.flatMap((request) => executed(client, request)),
      Effect.flatMap(answered(endpoint.service, endpoint.shape)),
    );

const commanded =
  <Self, Failure>(endpoint: Endpoint<Self, Failure>, client: HttpClient.HttpClient) =>
  (call: Call): Effect.Effect<unknown, Failure> =>
    refreshHeader(targetsOf(endpoint.service, call.args)).pipe(
      Effect.flatMap((header) =>
        Option.match(header, {
          onNone: () => sent(endpoint, client)(call),
          onSome: () =>
            requestOf(
              endpoint.origin,
              endpoint.service,
            )(call).pipe(
              Effect.map(withRefresh(header)),
              Effect.flatMap((request) => client.execute(request).pipe(Effect.orDie)),
              Effect.flatMap(unwrapped(endpoint)),
            ),
        }),
      ),
    );

const queried =
  <Self, Failure>(endpoint: Endpoint<Self, Failure>, client: HttpClient.HttpClient) =>
  (call: Call): Effect.Effect<unknown, Failure> => {
    if (endpoint.shape !== "effect") {
      return sent(endpoint, client)(call);
    }
    const decode = decodedWith(answerOf(endpoint.service, endpoint.shape));
    return jsonText(endpoint.service.args)(call.args).pipe(
      Effect.flatMap((args) => taken(endpoint.shelf, slotOf(endpoint.service.key, args))),
      Effect.flatMap(Option.match({ onNone: () => sent(endpoint, client)(call), onSome: decode })),
    );
  };

const fetcher =
  <Self, Failure>(endpoint: Endpoint<Self, Failure>) =>
  (client: HttpClient.HttpClient): Implementation<unknown, Failure> =>
  (args, cursor) => {
    if (methodOf(endpoint.service) === "POST") {
      return commanded(endpoint, client)({ args, cursor });
    }
    return queried(endpoint, client)({ args, cursor });
  };

const restLayer = <Self, Failure>(endpoint: Endpoint<Self, Failure>): Remoted<Self> => {
  const implementation = HttpClient.HttpClient.pipe(Effect.map(fetcher(endpoint)));
  return endpoint.service.toLayer(implementation);
};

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

/** @internal */
export const remoteLayer: Layer.Layer<Remote, UnsupportedService> = remoteLayerAt("");
