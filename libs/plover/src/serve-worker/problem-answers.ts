import { Effect, Option, String as Str, pipe } from "effect";
import type { Layer } from "effect";
import { Headers, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import { base } from "#/remotes/index.ts";

/** @hime5 plover.problem-answers.titles */
const TITLES: Readonly<Record<number, string>> = {
  404: "Not Found",
  410: "Gone",
  500: "Internal Server Error",
};

const isFramework = (request: HttpServerRequest.HttpServerRequest): boolean =>
  Str.startsWith(`${base}_`)(request.url);

const wantsProblem = (request: HttpServerRequest.HttpServerRequest): boolean =>
  !isFramework(request) &&
  pipe(
    Headers.get(request.headers, "accept"),
    Option.exists((accept) => Str.includes("json")(accept) && !Str.includes("text/html")(accept)),
  );

const problemOf = (status: number, title: string): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.jsonUnsafe(
    { type: "about:blank", title, status },
    {
      status,
      contentType: "application/problem+json",
      headers: { "cache-control": "no-store" },
    },
  );

const answered = (
  request: HttpServerRequest.HttpServerRequest,
  response: HttpServerResponse.HttpServerResponse,
): HttpServerResponse.HttpServerResponse =>
  pipe(
    Option.fromUndefinedOr(TITLES[response.status]),
    Option.filter(() => wantsProblem(request)),
    Option.match({
      onNone: () => response,
      onSome: (title) => problemOf(response.status, title),
    }),
  );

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
        return answered(request, response);
      }),
    { global: true },
  );
