import type { Remote } from "@r_masseater/plover-model/app-definition";
import {
  SERVICE_SHAPE,
  answerOf,
  jsonText,
  methodOf,
} from "@r_masseater/plover-model/remote-service";
import { Array as Arr, Effect } from "effect";
import { HttpServerResponse } from "effect/http";
import type { HttpServerRequest } from "effect/http";

import { causeAnswer, inputRefused, rejectionAnswer } from "#/answer-problem/index.ts";
import { sentWith } from "#/guard-command/index.ts";

import { envelopeOf, ran, wantedBy } from "./endpoint.ts";
import type { Endpoint, Input, Queries, Wanted } from "./endpoint.ts";
import { NEVER, freshJson, jsonAnswer } from "./json-answer.ts";
import { inputOf } from "./rest-input.ts";

/** @hime5 plover.handled.no-content */
const NO_CONTENT = 204;

const valueText = <Value, Failure>(
  endpoint: Endpoint<Value, Failure>,
  value: Value,
): Effect.Effect<string> => {
  if (endpoint.shape === SERVICE_SHAPE.silent) {
    return Effect.succeed("");
  }
  return jsonText(answerOf(endpoint.service, endpoint.shape))(value);
};

const envelope =
  (queries: Queries, wanted: readonly Wanted[]) =>
  (value: string): Effect.Effect<HttpServerResponse.HttpServerResponse, never, Remote> =>
    envelopeOf(queries, wanted)(value).pipe(Effect.map(freshJson));

const plainAnswer =
  <Value, Failure>(
    endpoint: Endpoint<Value, Failure>,
    request: HttpServerRequest.HttpServerRequest,
  ) =>
  (value: string): Effect.Effect<HttpServerResponse.HttpServerResponse> => {
    if (endpoint.shape === SERVICE_SHAPE.silent) {
      return Effect.succeed(
        HttpServerResponse.empty({ status: NO_CONTENT, headers: { "cache-control": NEVER } }),
      );
    }
    return jsonAnswer(request)(value);
  };

const succeeded =
  <Value, Failure>(
    endpoint: Endpoint<Value, Failure>,
    request: HttpServerRequest.HttpServerRequest,
    queries: Queries,
  ) =>
  (value: Value): Effect.Effect<HttpServerResponse.HttpServerResponse, never, Remote> => {
    const wanted = Arr.filter(wantedBy(request), () => methodOf(endpoint.service) === "POST");
    const respond = Arr.match(wanted, {
      onEmpty: () => plainAnswer(endpoint, request),
      onNonEmpty: (list) => envelope(queries, list),
    });
    return valueText(endpoint, value).pipe(Effect.flatMap(respond));
  };

const failed =
  <Value, Failure>(
    endpoint: Endpoint<Value, Failure>,
    request: HttpServerRequest.HttpServerRequest,
  ) =>
  (error: Failure): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
    rejectionAnswer(endpoint.service.error, request.url)(error);

const replied =
  <Value, Failure>(
    endpoint: Endpoint<Value, Failure>,
    request: HttpServerRequest.HttpServerRequest,
    queries: Queries,
  ) =>
  (input: Input): Effect.Effect<HttpServerResponse.HttpServerResponse, never, Remote> =>
    ran(endpoint)(input).pipe(
      sentWith(endpoint.service, request),
      Effect.matchEffect({
        onFailure: failed(endpoint, request),
        onSuccess: succeeded(endpoint, request, queries),
      }),
    );

/** @internal */
export const handled =
  <Value, Failure>(endpoint: Endpoint<Value, Failure>, queries: Queries) =>
  (
    request: HttpServerRequest.HttpServerRequest,
  ): Effect.Effect<HttpServerResponse.HttpServerResponse, never, Remote> =>
    inputOf(endpoint, request).pipe(
      Effect.matchEffect({
        onFailure: inputRefused(request),
        onSuccess: replied(endpoint, request, queries),
      }),
      Effect.catchCause(causeAnswer(request.url)),
    );
