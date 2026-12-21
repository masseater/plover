import { rpcPath } from "@r_masseater/plover-model/config/index.ts";
import type { Remote } from "@r_masseater/plover-model/model/index.ts";
import { shapeOf, streamRpc } from "@r_masseater/plover-model/remote.ts";
import type {
  Implementation,
  RemoteService,
  StreamRpc,
  UnsupportedService,
} from "@r_masseater/plover-model/remote.ts";
import { Array as Arr, Effect, Layer, Option, Stream, pipe } from "effect";
import type { HttpRouter } from "effect/http";
import { RpcGroup, RpcSerialization, RpcServer } from "effect/rpc";
import type { Rpc } from "effect/rpc";

import { base, services } from "#/remotes/index.ts";

import { bodyLimited } from "./body-limit.ts";
import { asStream, streamDefects } from "./defects.ts";
import { sameOriginOnly } from "./same-origin.ts";

type Handler<Self> = Layer.Layer<Rpc.Handler<string>, never, Self>;

/** @hime5 plover.rpc-layer.served */
interface Served {
  readonly rpc: StreamRpc<unknown, unknown>;
  readonly handler: Handler<Remote>;
}

const serve =
  <Value, Failure>(run: Implementation<Value, Failure>) =>
  (payload: unknown): Stream.Stream<Value, Failure> =>
    run(payload, Option.none()).pipe(asStream, Stream.catchCause(streamDefects));

const streamServed = (service: RemoteService<Remote, unknown, unknown>): Served => {
  const rpc = streamRpc(service);
  const handler = service.pipe(Effect.map(serve));
  return { rpc, handler: RpcGroup.make(rpc).toLayerHandler(service.key, handler) };
};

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
    Layer.provide(bodyLimited.layer),
    Layer.provide(handlersOf(served)),
    Layer.provide(RpcSerialization.layerNdjson),
  );
};

const servedOf = (
  service: RemoteService<Remote, unknown, unknown>,
): Effect.Effect<readonly Served[], UnsupportedService> =>
  shapeOf(service).pipe(
    Effect.map((shape) => {
      if (shape === "stream") {
        return [streamServed(service)];
      }
      return [];
    }),
  );

/**
 * @hime5 plover.rpc-layer.rpc-layer
 * @internal
 */
export const rpcLayer: Layer.Layer<never, UnsupportedService, HttpRouter.HttpRouter | Remote> =
  Layer.unwrap(
    Effect.forEach(services, servedOf, { concurrency: 1 }).pipe(
      Effect.map(Arr.flatten),
      Effect.map(serverOf),
    ),
  );
