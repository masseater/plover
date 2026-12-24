import { apiPath } from "@r_masseater/plover-model/config/index.ts";
import type { Remote } from "@r_masseater/plover-model/model/index.ts";
import { answerOf, jsonText, methodOf, shapeOf } from "@r_masseater/plover-model/remote.ts";
import type {
  Method,
  RemoteService,
  UnsupportedService,
} from "@r_masseater/plover-model/remote.ts";
import { Array as Arr, Effect, Layer, Option, pipe } from "effect";
import type { Context } from "effect";
import { Base64Url } from "effect/encoding";
import { Headers, HttpRouter, HttpServerResponse } from "effect/http";
import type { HttpServerRequest } from "effect/http";

import { base, services } from "#/remotes/index.ts";

import { envelopeOf, queriesIn, ran, wantedBy } from "./endpoint.ts";
import type { AnyEndpoint, Endpoint, Input, Queries, Wanted } from "./endpoint.ts";
import { causeAnswer, rejectionAnswer } from "./problem-details.ts";
import { idempotent, inputOf, inputRefused, sameOriginOnly } from "./rest-input.ts";

/** @hime5 plover.rest-layer.json-type */
const JSON_TYPE = "application/json";

/** @hime5 plover.rest-layer.ok */
const OK = 200;

/** @hime5 plover.rest-layer.empty */
const EMPTY = 204;

/** @hime5 plover.rest-layer.unchanged */
const UNCHANGED = 304;

/** @hime5 plover.rest-layer.revalidate */
const REVALIDATE = "private, no-cache";

/** @hime5 plover.rest-layer.never */
const NEVER = "no-store";

/** @hime5 plover.rest-layer.tag-start */
const TAG_START = 0;

/** @hime5 plover.rest-layer.tag-bytes */
const TAG_BYTES = 18;

/** @hime5 plover.rest-layer.request */
type Request = HttpServerRequest.HttpServerRequest;

/** @hime5 plover.rest-layer.response */
type Response = HttpServerResponse.HttpServerResponse;

/** @hime5 plover.rest-layer.routed */
type Routed = HttpRouter.HttpRouter | Remote;

const textResponse =
  (status: number, cache: string, contentType: string) =>
  (body: string): Response =>
    HttpServerResponse.text(body, { status, contentType, headers: { "cache-control": cache } });

const digestOf = (body: string): Effect.Effect<ArrayBuffer> =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)));

const tagOf = (body: string): Effect.Effect<string> =>
  digestOf(body).pipe(
    Effect.map((digest) => new Uint8Array(digest, TAG_START, TAG_BYTES)),
    Effect.map((bytes) => `W/"${Base64Url.encode(bytes)}"`),
  );

const revalidated =
  (request: Request, body: string) =>
  (tag: string): Response => {
    if (Option.contains(Headers.get(request.headers, "if-none-match"), tag)) {
      return HttpServerResponse.empty({
        status: UNCHANGED,
        headers: { "cache-control": REVALIDATE, etag: tag },
      });
    }
    const response = textResponse(OK, REVALIDATE, JSON_TYPE)(body);
    return response.pipe(HttpServerResponse.setHeader("etag", tag));
  };

const answered =
  (request: Request) =>
  (body: string): Effect.Effect<Response> => {
    if (request.method === "GET") {
      return tagOf(body).pipe(Effect.map(revalidated(request, body)));
    }
    return Effect.succeed(textResponse(OK, NEVER, JSON_TYPE)(body));
  };

const valueText = <Value, Failure>(
  endpoint: Endpoint<Value, Failure>,
  value: Value,
): Effect.Effect<string> => {
  if (endpoint.shape === "silent") {
    return Effect.succeed("");
  }
  return jsonText(answerOf(endpoint.service, endpoint.shape))(value);
};

const envelope =
  (queries: Queries, wanted: readonly Wanted[]) =>
  (value: string): Effect.Effect<Response, never, Remote> =>
    envelopeOf(queries, wanted)(value).pipe(Effect.map(textResponse(OK, NEVER, JSON_TYPE)));

const plainAnswer =
  <Value, Failure>(endpoint: Endpoint<Value, Failure>, request: Request) =>
  (value: string): Effect.Effect<Response> => {
    if (endpoint.shape === "silent") {
      return Effect.succeed(
        HttpServerResponse.empty({ status: EMPTY, headers: { "cache-control": NEVER } }),
      );
    }
    return answered(request)(value);
  };

const succeeded =
  <Value, Failure>(endpoint: Endpoint<Value, Failure>, request: Request, queries: Queries) =>
  (value: Value): Effect.Effect<Response, never, Remote> => {
    const wanted = Arr.filter(wantedBy(request), () => methodOf(endpoint.service) === "POST");
    const respond = Arr.match(wanted, {
      onEmpty: () => plainAnswer(endpoint, request),
      onNonEmpty: (list) => envelope(queries, list),
    });
    return valueText(endpoint, value).pipe(Effect.flatMap(respond));
  };

const failed =
  <Value, Failure>(endpoint: Endpoint<Value, Failure>, request: Request) =>
  (error: Failure): Effect.Effect<Response> =>
    rejectionAnswer(endpoint.service.error, request.url)(error);

const replied =
  <Value, Failure>(endpoint: Endpoint<Value, Failure>, request: Request, queries: Queries) =>
  (input: Input): Effect.Effect<Response, never, Remote> =>
    ran(endpoint)(input).pipe(
      Effect.matchEffect({
        onFailure: failed(endpoint, request),
        onSuccess: succeeded(endpoint, request, queries),
      }),
      Effect.catchCause(causeAnswer(request.url)),
    );

const repliedOnce =
  <Value, Failure>(endpoint: Endpoint<Value, Failure>, request: Request, queries: Queries) =>
  (input: Input): Effect.Effect<Response, never, Remote> => {
    const reply = replied(endpoint, request, queries)(input);
    if (methodOf(endpoint.service) !== "POST") {
      return reply;
    }
    return jsonText(endpoint.service.args)(input.args).pipe(
      Effect.flatMap((text) => idempotent(request, endpoint.service.key, text)(reply)),
    );
  };

const handled =
  <Value, Failure>(endpoint: Endpoint<Value, Failure>, queries: Queries) =>
  (request: Request): Effect.Effect<Response, never, Remote> =>
    inputOf(endpoint, request).pipe(
      Effect.matchEffect({
        onFailure: inputRefused(request),
        onSuccess: repliedOnce(endpoint, request, queries),
      }),
      Effect.catchCause(causeAnswer(request.url)),
    );

const routeIn =
  (queries: Queries, endpoint: AnyEndpoint) =>
  (context: Context.Context<Remote>): Layer.Layer<never, never, HttpRouter.HttpRouter> => {
    const path: HttpRouter.PathInput = `${apiPath(base)}${endpoint.service.key}`;
    const handle = handled(endpoint, queries);
    const served =
      (request: Request) =>
      (current: Context.Context<never>): Effect.Effect<Response> =>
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
