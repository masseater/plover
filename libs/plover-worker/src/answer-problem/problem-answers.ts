import { Effect, Option, Record as Rec, String as Str, pipe } from "effect";
import type { Layer } from "effect";
import { Headers, HttpRouter, HttpServerRequest } from "effect/http";
import type { HttpServerResponse } from "effect/http";

import { base } from "#/remotes/index.ts";

import { problemOf, problemResponse } from "./problem-details.ts";

/** @hime5 plover.problem-answers.answered-statuses */
const ANSWERED: Readonly<Record<string, true>> = { "404": true, "410": true, "500": true };

const isFramework = (request: HttpServerRequest.HttpServerRequest): boolean =>
  Str.startsWith(`${base}_`)(request.url);

const wantsProblem = (request: HttpServerRequest.HttpServerRequest): boolean =>
  !isFramework(request) &&
  pipe(
    Headers.get(request.headers, "accept"),
    Option.exists((accept) => Str.includes("json")(accept) && !Str.includes("text/html")(accept)),
  );

const isJson = ({ headers }: HttpServerResponse.HttpServerResponse): boolean =>
  pipe(Headers.get(headers, "content-type"), Option.exists(Str.includes("json")));

const answered = (
  request: HttpServerRequest.HttpServerRequest,
  response: HttpServerResponse.HttpServerResponse,
): Effect.Effect<HttpServerResponse.HttpServerResponse> => {
  if (!Rec.has(ANSWERED, `${response.status}`) || isJson(response) || !wantsProblem(request)) {
    return Effect.succeed(response);
  }
  return problemOf(response.status, request.url, Option.none()).pipe(
    Effect.map((problem) => problemResponse(problem, {})),
  );
};

/**
 * @hime5 plover.problem-answers.problem-answers-layer
 * @internal
 */
export const problemAnswersLayer: Layer.Layer<never, never, HttpRouter.HttpRouter> =
  HttpRouter.middleware(
    (effect) =>
      Effect.gen(function* problem() {
        const request = yield* HttpServerRequest.HttpServerRequest;
        const response = yield* effect;
        return yield* answered(request, response);
      }),
    { global: true },
  );
