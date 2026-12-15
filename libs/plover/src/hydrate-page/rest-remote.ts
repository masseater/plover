import { Effect, Option, Schema } from "effect";
import type { Layer } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import type { HttpClientResponse } from "effect/http";

import { apiPath } from "#/config/index.ts";
import { Refreshed, isOptimistic, targetsOf } from "#/refresh.ts";
import { answerOf, cursorOf, jsonOf, jsonText, methodOf } from "#/remote.ts";
import type { Implementation, RemoteService, Shape } from "#/remote.ts";
import { base } from "#/remotes/index.ts";
import { lostOr, serverFailure, tracedFailure, transportFailure } from "#/server-failures/index.ts";

import { measuredCommand, waitedForPage } from "./framework-metrics.ts";
import { executed } from "./retry.ts";
import { refreshHeader, shelved, slotOf, taken, withRefresh } from "./single-flight.ts";
import type { Shelf } from "./single-flight.ts";

/** @hime5 plover.rest-remote.json-type */
const JSON_TYPE = "application/json";

/** @hime5 plover.rest-remote.empty */
const EMPTY = 204;

/** @hime5 plover.rest-remote.rejected */
const REJECTED = 422;

/** @hime5 plover.rest-remote.success */
const SUCCESS = 200;

/** @hime5 plover.rest-remote.redirection */
const REDIRECTION = 300;

/** @internal */
export type Service<Self, Failure> = RemoteService<Self, unknown, Failure>;

/** @hime5 plover.rest-remote.answer */
type Answer = HttpClientResponse.HttpClientResponse;

/** @hime5 plover.rest-remote.param */
type Param = readonly [string, string];

/** @hime5 plover.rest-remote.call */
interface Call {
  readonly args: unknown;
  readonly cursor: Option.Option<unknown>;
}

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

const bodyOf =
  (key: string) =>
  (answer: Answer): Effect.Effect<string> =>
    answer.text.pipe(
      Effect.mapError((lost) => transportFailure(key, lost)),
      Effect.orDie,
    );

const answered =
  <Self, Failure>(service: Service<Self, Failure>, shape: Shape) =>
  (answer: Answer): Effect.Effect<unknown, Failure> => {
    const text = bodyOf(service.key)(answer);
    if (answer.status === EMPTY) {
      return Effect.void;
    }
    if (answer.status === REJECTED) {
      return text.pipe(Effect.flatMap(rejected(service)));
    }
    if (!isSuccess(answer.status)) {
      return text.pipe(
        Effect.flatMap((body) => Effect.die(serverFailure(answer.status, service.key, body))),
      );
    }
    const decode = decodedWith(answerOf(service, shape));
    return text.pipe(Effect.flatMap(decode));
  };

/** @internal */
export interface Endpoint<Self, Failure> {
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
    return bodyOf(service.key)(answer).pipe(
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
      Effect.flatMap((request) => executed(client, request, endpoint.service.key)),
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
              Effect.flatMap((request) =>
                client
                  .execute(request)
                  .pipe(Effect.mapError(lostOr(endpoint.service.key)), Effect.orDie),
              ),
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
    const { service } = endpoint;
    if (methodOf(service) === "POST") {
      const call = { command: service.key, optimistic: isOptimistic(service, args) };
      return commanded(
        endpoint,
        client,
      )({ args, cursor }).pipe(measuredCommand(call), tracedFailure);
    }
    const fetched = queried(endpoint, client)({ args, cursor });
    if (endpoint.shape === "infinite" && Option.isSome(cursor)) {
      return fetched.pipe(waitedForPage(service.key), tracedFailure);
    }
    return tracedFailure(fetched);
  };

/** @internal */
export const restLayer = <Self, Failure>(
  endpoint: Endpoint<Self, Failure>,
): Layer.Layer<Self, never, HttpClient.HttpClient> => {
  const implementation = HttpClient.HttpClient.pipe(Effect.map(fetcher(endpoint)));
  return endpoint.service.toLayer(implementation);
};
