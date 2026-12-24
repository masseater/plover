import { apiPath } from "@r_masseater/plover-model/config/index.ts";
import { Refreshed, isOptimistic, targetsOf } from "@r_masseater/plover-model/refresh.ts";
import {
  answerOf,
  cursorOf,
  jsonOf,
  jsonText,
  methodOf,
  queryBodyOf,
  tooLongForGet,
} from "@r_masseater/plover-model/remote.ts";
import type { Implementation, RemoteService, Shape } from "@r_masseater/plover-model/remote.ts";
import {
  serverFailure,
  tracedFailure,
  transportFailure,
} from "@r_masseater/plover-model/server-failures/index.ts";
import { Array as Arr, Effect, Option, Random, Schema } from "effect";
import type { Layer } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import type { HttpClientResponse } from "effect/http";

import { base } from "#/remotes/index.ts";

import { measuredCommand, waitedForPage } from "./framework-metrics.ts";
import { IDEMPOTENCY_KEY, executed } from "./retry.ts";
import { flown, refreshHeader, slotOf, taken, withRefresh } from "./single-flight.ts";
import type { Landed, Shelf } from "./single-flight.ts";

/** @hime5 plover.rest-remote.json-type */
const JSON_TYPE = "application/json";

/** @hime5 plover.rest-remote.empty */
const EMPTY = 204;

/** @hime5 plover.rest-remote.conflict */
const CONFLICT = 409;

/** @hime5 plover.rest-remote.unprocessable */
const UNPROCESSABLE = 422;

/** @hime5 plover.rest-remote.rejected */
const REJECTED: ReadonlySet<number> = new Set([CONFLICT, UNPROCESSABLE]);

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

/** @hime5 plover.rest-remote.key-word */
const KEY_WORD = 4_294_967_296;

/** @hime5 plover.rest-remote.key-words */
const KEY_WORDS = 4;

/** @hime5 plover.rest-remote.lowest-word */
const LOWEST_WORD = 0;

/** @hime5 plover.rest-remote.hex */
const HEX = 16;

const callKey: Effect.Effect<string> = Random.nextIntBetween(LOWEST_WORD, KEY_WORD).pipe(
  Effect.replicateEffect(KEY_WORDS),
  Effect.map(Arr.map((word) => word.toString(HEX))),
  Effect.map(Arr.join("-")),
);

const postedQuery =
  (url: string) =>
  (text: string, more: readonly Param[]): Effect.Effect<HttpClientRequest.HttpClientRequest> =>
    queryBodyOf(
      text,
      Option.map(Arr.head(more), ([, cursor]) => cursor),
    ).pipe(
      Effect.map((body) =>
        HttpClientRequest.post(url).pipe(HttpClientRequest.bodyText(body, JSON_TYPE)),
      ),
    );

const queryOf =
  (url: string) =>
  (text: string, more: readonly Param[]): Effect.Effect<HttpClientRequest.HttpClientRequest> => {
    const get = getOf(url)([["args", text], ...more]);
    if (tooLongForGet(get)) {
      return postedQuery(url)(text, more);
    }
    return Effect.succeed(get);
  };

const postOf =
  (url: string) =>
  ([text, key]: readonly [string, string]): HttpClientRequest.HttpClientRequest =>
    HttpClientRequest.post(url).pipe(
      HttpClientRequest.bodyText(text, JSON_TYPE),
      HttpClientRequest.setHeader(IDEMPOTENCY_KEY, key),
    );

const requestOf =
  <Self, Failure>(origin: string, service: Service<Self, Failure>) =>
  ({ args, cursor }: Call): Effect.Effect<HttpClientRequest.HttpClientRequest> => {
    const url = urlOf(origin, service);
    const body = jsonText(service.args)(args);
    if (methodOf(service) === "POST") {
      return Effect.all([body, callKey], { concurrency: 1 }).pipe(Effect.map(postOf(url)));
    }
    const params = Effect.all([body, cursorParams(service, cursor)], { concurrency: 1 });
    return params.pipe(Effect.flatMap(([text, more]) => queryOf(url)(text, more)));
  };

const rejected =
  <Self, Failure>(service: Service<Self, Failure>) =>
  (text: string): Effect.Effect<never, Failure> =>
    decodedWith(Schema.Struct({ failure: service.error }))(text).pipe(
      Effect.flatMap(({ failure }) => Effect.fail(failure)),
    );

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
    if (REJECTED.has(answer.status)) {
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

const withoutRefreshes = (value: unknown): Landed => ({ value, refreshed: [] });

const unwrapped =
  <Self, Failure>({ service, shape }: Endpoint<Self, Failure>) =>
  (answer: Answer): Effect.Effect<Landed, Failure> => {
    if (answer.status !== SUCCESS) {
      return answered(service, shape)(answer).pipe(Effect.map(withoutRefreshes));
    }
    const value = (text: string): Effect.Effect<unknown> => {
      if (shape === "silent") {
        return Effect.void;
      }
      return decodedWith(answerOf(service, shape))(text);
    };
    return bodyOf(service.key)(answer).pipe(
      Effect.flatMap(decodedWith(Refreshed)),
      Effect.flatMap(({ value: text, refreshed }) =>
        value(text).pipe(Effect.map((decoded) => ({ value: decoded, refreshed }))),
      ),
    );
  };

const sent =
  <Self, Failure>(endpoint: Endpoint<Self, Failure>, client: HttpClient.HttpClient) =>
  (call: Call): Effect.Effect<unknown, Failure> =>
    requestOf(
      endpoint.origin,
      endpoint.service,
    )(call).pipe(
      Effect.flatMap((request) =>
        executed(client, request, {
          key: endpoint.service.key,
          reads: methodOf(endpoint.service) === "GET",
        }),
      ),
      Effect.flatMap(answered(endpoint.service, endpoint.shape)),
    );

const commanded =
  <Self, Failure>(endpoint: Endpoint<Self, Failure>, client: HttpClient.HttpClient) =>
  (call: Call): Effect.Effect<unknown, Failure> =>
    refreshHeader(targetsOf(endpoint.service, call.args)).pipe(
      Effect.flatMap((header) =>
        Option.match(header, {
          onNone: () => sent(endpoint, client)(call).pipe(Effect.map(withoutRefreshes)),
          onSome: () =>
            requestOf(
              endpoint.origin,
              endpoint.service,
            )(call).pipe(
              Effect.map(withRefresh(header)),
              Effect.flatMap((request) =>
                executed(client, request, { key: endpoint.service.key, reads: false }),
              ),
              Effect.flatMap(unwrapped(endpoint)),
            ),
        }),
      ),
      flown(endpoint.shelf),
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
