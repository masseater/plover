import { Array as Arr, Effect, Layer, Option, Schema, pipe } from "effect";
import type { Context } from "effect";
import { Base64Url } from "effect/encoding";
import { Headers, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import { apiPath } from "#/config/index.ts";
import type { Remote } from "#/model/index.ts";
import { answerOf, cursorOf, jsonText, methodOf, shapeOf } from "#/remote.ts";
import type { RemoteService, UnsupportedService } from "#/remote.ts";
import { base, services } from "#/remotes/index.ts";

import { INTERNAL } from "./defects.ts";
import { BadArgs, decoded, envelopeOf, queriesIn, ran, wantedBy } from "./endpoint.ts";
import type { AnyEndpoint, Endpoint, Input, Queries, Wanted } from "./endpoint.ts";
import { sameOriginOnly } from "./same-origin.ts";

/** @hime5 plover.rest-layer.json-type */
const JSON_TYPE = "application/json";

/** @hime5 plover.rest-layer.problem-type */
const PROBLEM_TYPE = "application/problem+json";

/** @hime5 plover.rest-layer.ok */
const OK = 200;

/** @hime5 plover.rest-layer.empty */
const EMPTY = 204;

/** @hime5 plover.rest-layer.unchanged */
const UNCHANGED = 304;

/** @hime5 plover.rest-layer.bad */
const BAD = 400;

/** @hime5 plover.rest-layer.rejected */
const REJECTED = 422;

/** @hime5 plover.rest-layer.defect */
const DEFECT = 500;

/** @hime5 plover.rest-layer.revalidate */
const REVALIDATE = "private, no-cache";

/** @hime5 plover.rest-layer.never */
const NEVER = "no-store";

/** @hime5 plover.rest-layer.tag-start */
const TAG_START = 0;

/** @hime5 plover.rest-layer.tag-bytes */
const TAG_BYTES = 18;

/** @hime5 plover.rest-layer.no-args */
const NO_ARGS = "{}";

/** @hime5 plover.rest-layer.bad-args */
const BAD_ARGS = "The arguments do not fit the service's schema";

/** @hime5 plover.rest-layer.problem */
const Problem = Schema.Struct({ title: Schema.String, status: Schema.Finite });

/** @hime5 plover.rest-layer.request */
type Request = HttpServerRequest.HttpServerRequest;

/** @hime5 plover.rest-layer.response */
type Response = HttpServerResponse.HttpServerResponse;

/** @hime5 plover.rest-layer.routed */
type Routed = HttpRouter.HttpRouter | Remote;

const paramOf = (request: Request, name: string): Option.Option<string> =>
  pipe(
    HttpServerRequest.toURL(request),
    Option.flatMap((url) => Option.fromNullishOr(url.searchParams.get(name))),
  );

const nonEmpty = (text: string): string => {
  if (text === "") {
    return NO_ARGS;
  }
  return text;
};

const argsText = <Value, Failure>(
  endpoint: Endpoint<Value, Failure>,
  request: Request,
): Effect.Effect<string, BadArgs> => {
  if (methodOf(endpoint.service) === "GET") {
    return paramOf(request, "args").pipe(
      Option.getOrElse(() => NO_ARGS),
      Effect.succeed,
    );
  }
  return request.text.pipe(
    Effect.mapBoth({ onFailure: () => BadArgs.make(), onSuccess: nonEmpty }),
  );
};

const decodedCursor =
  (request: Request) =>
  (schema: Schema.Codec<unknown, unknown>): Effect.Effect<Option.Option<unknown>, BadArgs> =>
    Option.match(paramOf(request, "cursor"), {
      onNone: () => Effect.succeedNone,
      onSome: (text) => decoded(schema)(text).pipe(Effect.asSome),
    });

const cursorText = <Value, Failure>(
  endpoint: Endpoint<Value, Failure>,
  request: Request,
): Effect.Effect<Option.Option<unknown>, BadArgs> =>
  endpoint.service.pipe(
    cursorOf,
    Option.match({
      onNone: () => Effect.succeedNone,
      onSome: decodedCursor(request),
    }),
  );

const inputOf = <Value, Failure>(
  endpoint: Endpoint<Value, Failure>,
  request: Request,
): Effect.Effect<Input, BadArgs> => {
  const args = argsText(endpoint, request).pipe(Effect.flatMap(decoded(endpoint.service.args)));
  return Effect.all({ args, cursor: cursorText(endpoint, request) }, { concurrency: 1 });
};

const textResponse =
  (status: number, cache: string, contentType: string) =>
  (body: string): Response =>
    HttpServerResponse.text(body, { status, contentType, headers: { "cache-control": cache } });

const problem = (status: number, title: string): Effect.Effect<Response> =>
  jsonText(Problem)({ title, status }).pipe(Effect.map(textResponse(status, NEVER, PROBLEM_TYPE)));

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
  <Value, Failure>(endpoint: Endpoint<Value, Failure>, request: Request) =>
  (body: string): Effect.Effect<Response> => {
    if (methodOf(endpoint.service) === "GET") {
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
    return answered(endpoint, request)(value);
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
  <Value, Failure>(endpoint: Endpoint<Value, Failure>) =>
  (error: Failure): Effect.Effect<Response> =>
    jsonText(endpoint.service.error)(error).pipe(
      Effect.map(textResponse(REJECTED, NEVER, JSON_TYPE)),
    );

const replied =
  <Value, Failure>(endpoint: Endpoint<Value, Failure>, request: Request, queries: Queries) =>
  (input: Input): Effect.Effect<Response, never, Remote> =>
    ran(endpoint)(input).pipe(
      Effect.matchEffect({
        onFailure: failed(endpoint),
        onSuccess: succeeded(endpoint, request, queries),
      }),
    );

const badRequest = (): Effect.Effect<Response> => problem(BAD, BAD_ARGS);

const defect = (): Effect.Effect<Response> => problem(DEFECT, INTERNAL);

const handled =
  <Value, Failure>(endpoint: Endpoint<Value, Failure>, queries: Queries) =>
  (request: Request): Effect.Effect<Response, never, Remote> =>
    inputOf(endpoint, request).pipe(
      Effect.matchEffect({ onFailure: badRequest, onSuccess: replied(endpoint, request, queries) }),
      Effect.catchCause(defect),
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
    return HttpRouter.add(methodOf(endpoint.service), path, (request) =>
      Effect.context().pipe(Effect.flatMap(served(request))),
    );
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
