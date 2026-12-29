import type { Remote } from "@r_masseater/plover-model/app-definition";
import { apiPath } from "@r_masseater/plover-model/framework-paths";
import { methodOf, shapeOf } from "@r_masseater/plover-model/remote-service";
import type {
  Method,
  RemoteService,
  UnsupportedService,
} from "@r_masseater/plover-model/remote-service";
import { Array as Arr, Effect, Layer, pipe } from "effect";
import type { Context } from "effect";
import { HttpRouter } from "effect/http";
import type { HttpServerRequest, HttpServerResponse } from "effect/http";

import { sameOriginOnly } from "#/answer-problem/index.ts";
import { base, services } from "#/remotes/index.ts";

import { queriesIn } from "./endpoint.ts";
import type { AnyEndpoint, Queries } from "./endpoint.ts";
import { handled } from "./handled.ts";

/** @hime5 plover.rest-layer.routed */
type Routed = HttpRouter.HttpRouter | Remote;

const routeIn =
  (queries: Queries, endpoint: AnyEndpoint) =>
  (context: Context.Context<Remote>): Layer.Layer<never, never, HttpRouter.HttpRouter> => {
    const path: HttpRouter.PathInput = `${apiPath(base)}${endpoint.service.key}`;
    const handle = handled(endpoint, queries);
    const served =
      (request: HttpServerRequest.HttpServerRequest) =>
      (current: Context.Context<never>): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
        handle(request).pipe(Effect.provideContext(current), Effect.provideContext(context));
    const routed = (method: Method): Layer.Layer<never, never, HttpRouter.HttpRouter> =>
      HttpRouter.add(method, path, (request) =>
        Effect.context().pipe(Effect.flatMap(served(request))),
      );
    if (methodOf(endpoint.service) === "GET") {
      return Layer.mergeAll(routed("GET"), routed("POST"));
    }
    return routed("POST");
  };

const routeOf =
  (queries: Queries) =>
  (endpoint: AnyEndpoint): Layer.Layer<never, never, Routed> =>
    Effect.context<Remote>().pipe(Effect.map(routeIn(queries, endpoint)), Layer.unwrap);

const endpointsOf = (
  service: RemoteService<Remote, unknown, unknown>,
): Effect.Effect<readonly AnyEndpoint[], UnsupportedService> =>
  shapeOf(service).pipe(
    Effect.map((shape) => {
      if (shape === "stream") {
        return [];
      }
      return [{ service, shape }];
    }),
  );

const routesOf = (endpoints: readonly AnyEndpoint[]): Layer.Layer<never, never, Routed> => {
  const route = routeOf(queriesIn(endpoints));
  const routes = pipe(endpoints, Arr.map(route));
  return Layer.mergeAll(Layer.empty, ...routes).pipe(Layer.provide(sameOriginOnly.layer));
};

/**
 * @hime5 plover.rest-layer.rest-layer
 * @internal
 */
export const restLayer: Layer.Layer<never, UnsupportedService, HttpRouter.HttpRouter | Remote> =
  Layer.unwrap(
    Effect.forEach(services, endpointsOf, { concurrency: 1 }).pipe(
      Effect.map(Arr.flatten),
      Effect.map(routesOf),
    ),
  );
