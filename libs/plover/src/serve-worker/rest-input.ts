import { Effect, Option, pipe } from "effect";
import type { Schema } from "effect";
import { HttpServerRequest } from "effect/http";

import type { LimitExceeded } from "#/limit-errors.ts";
import { cursorOf, methodOf } from "#/remote.ts";

import { postedText } from "./body-limit.ts";
import { decoded } from "./endpoint.ts";
import type { BadArgs, Endpoint, Input } from "./endpoint.ts";

export { inputRefused } from "./body-limit.ts";
export { idempotent } from "./idempotency.ts";
export { sameOriginOnly } from "./same-origin.ts";

/** @hime5 plover.rest-input.no-args */
const NO_ARGS = "{}";

const paramOf = (
  request: HttpServerRequest.HttpServerRequest,
  name: string,
): Option.Option<string> =>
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
  request: HttpServerRequest.HttpServerRequest,
): Effect.Effect<string, BadArgs | LimitExceeded> => {
  if (methodOf(endpoint.service) === "GET") {
    return paramOf(request, "args").pipe(
      Option.getOrElse(() => NO_ARGS),
      Effect.succeed,
    );
  }
  return postedText(endpoint.service, request).pipe(Effect.map(nonEmpty));
};

const decodedCursor =
  (request: HttpServerRequest.HttpServerRequest) =>
  (schema: Schema.Codec<unknown, unknown>): Effect.Effect<Option.Option<unknown>, BadArgs> =>
    Option.match(paramOf(request, "cursor"), {
      onNone: () => Effect.succeedNone,
      onSome: (text) => decoded(schema)(text).pipe(Effect.asSome),
    });

const cursorText = <Value, Failure>(
  endpoint: Endpoint<Value, Failure>,
  request: HttpServerRequest.HttpServerRequest,
): Effect.Effect<Option.Option<unknown>, BadArgs> =>
  endpoint.service.pipe(
    cursorOf,
    Option.match({
      onNone: () => Effect.succeedNone,
      onSome: decodedCursor(request),
    }),
  );

/** @internal */
export const inputOf = <Value, Failure>(
  endpoint: Endpoint<Value, Failure>,
  request: HttpServerRequest.HttpServerRequest,
): Effect.Effect<Input, BadArgs | LimitExceeded> => {
  const args = argsText(endpoint, request).pipe(Effect.flatMap(decoded(endpoint.service.args)));
  return Effect.all({ args, cursor: cursorText(endpoint, request) }, { concurrency: 1 });
};
