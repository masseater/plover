import type { Remote } from "@r_masseater/plover-model/app-definition";
import { answerOf, jsonText, methodOf } from "@r_masseater/plover-model/remote-service";
import { Array as Arr, Effect } from "effect";
import { HttpServerResponse } from "effect/http";
import type { HttpServerRequest } from "effect/http";

import { causeAnswer, inputRefused, rejectionAnswer } from "#/answer-problem/index.ts";
import { sentWith } from "#/guard-command/index.ts";

import { envelopeOf, ran, wantedBy } from "./endpoint.ts";
import type { Endpoint, Input, Queries, Wanted } from "./endpoint.ts";
import { NEVER, freshJson, jsonAnswer } from "./json-answer.ts";
import { inputOf } from "./rest-input.ts";

/** @hime5 plover.handled.empty */
const EMPTY = 204;

/** @hime5 plover.handled.request */
type Request = HttpServerRequest.HttpServerRequest;

/** @hime5 plover.handled.response */
type Response = HttpServerResponse.HttpServerResponse;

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
    envelopeOf(queries, wanted)(value).pipe(Effect.map(freshJson));

const plainAnswer =
  <Value, Failure>(endpoint: Endpoint<Value, Failure>, request: Request) =>
  (value: string): Effect.Effect<Response> => {
    if (endpoint.shape === "silent") {
      return Effect.succeed(
        HttpServerResponse.empty({ status: EMPTY, headers: { "cache-control": NEVER } }),
      );
    }
    return jsonAnswer(request)(value);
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
      sentWith(endpoint.service, request),
      Effect.matchEffect({
        onFailure: failed(endpoint, request),
        onSuccess: succeeded(endpoint, request, queries),
      }),
      Effect.catchCause(causeAnswer(request.url)),
    );

/** @internal */
export const handled =
  <Value, Failure>(endpoint: Endpoint<Value, Failure>, queries: Queries) =>
  (request: Request): Effect.Effect<Response, never, Remote> =>
    inputOf(endpoint, request).pipe(
      Effect.matchEffect({
        onFailure: inputRefused(request),
        onSuccess: replied(endpoint, request, queries),
      }),
      Effect.catchCause(causeAnswer(request.url)),
    );
