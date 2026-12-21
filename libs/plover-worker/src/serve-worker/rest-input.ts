import type { LimitExceeded } from "@r_masseater/plover-model/limit-errors.ts";
import { cursorOf, methodOf, readQueryBody } from "@r_masseater/plover-model/remote.ts";
import { Effect, Option, pipe } from "effect";
import type { Schema } from "effect";
import { HttpServerRequest } from "effect/http";

import { postedText } from "./body-limit.ts";
import { BadArgs, decoded } from "./endpoint.ts";
import type { Endpoint, Input } from "./endpoint.ts";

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

/** @hime5 plover.rest-input.texts */
interface Texts {
  readonly args: string;
  readonly cursor: Option.Option<string>;
}

const textsOfGet = (request: HttpServerRequest.HttpServerRequest): Effect.Effect<Texts> =>
  Effect.succeed({
    args: Option.getOrElse(paramOf(request, "args"), () => NO_ARGS),
    cursor: paramOf(request, "cursor"),
  });

const textsOfPostedQuery = <Value, Failure>(
  endpoint: Endpoint<Value, Failure>,
  request: HttpServerRequest.HttpServerRequest,
): Effect.Effect<Texts, BadArgs | LimitExceeded> =>
  postedText(endpoint.service, request).pipe(
    Effect.flatMap((text) => readQueryBody(text).pipe(Effect.mapError(() => BadArgs.make()))),
    Effect.map(({ args, cursor }) => ({ args, cursor: Option.fromNullishOr(cursor) })),
  );

const textsOf = <Value, Failure>(
  endpoint: Endpoint<Value, Failure>,
  request: HttpServerRequest.HttpServerRequest,
): Effect.Effect<Texts, BadArgs | LimitExceeded> => {
  if (methodOf(endpoint.service) === "POST") {
    return postedText(endpoint.service, request).pipe(
      Effect.map((text) => ({ args: nonEmpty(text), cursor: Option.none() })),
    );
  }
  if (request.method === "POST") {
    return textsOfPostedQuery(endpoint, request);
  }
  return textsOfGet(request);
};

const decodedCursor =
  (cursor: Option.Option<string>) =>
  (schema: Schema.Codec<unknown, unknown>): Effect.Effect<Option.Option<unknown>, BadArgs> =>
    Option.match(cursor, {
      onNone: () => Effect.succeedNone,
      onSome: (text) => decoded(schema)(text).pipe(Effect.asSome),
    });

const cursorOfTexts = <Value, Failure>(
  endpoint: Endpoint<Value, Failure>,
  cursor: Option.Option<string>,
): Effect.Effect<Option.Option<unknown>, BadArgs> =>
  endpoint.service.pipe(
    cursorOf,
    Option.match({
      onNone: () => Effect.succeedNone,
      onSome: decodedCursor(cursor),
    }),
  );

/** @internal */
export const inputOf = <Value, Failure>(
  endpoint: Endpoint<Value, Failure>,
  request: HttpServerRequest.HttpServerRequest,
): Effect.Effect<Input, BadArgs | LimitExceeded> =>
  textsOf(endpoint, request).pipe(
    Effect.flatMap(({ args, cursor }) =>
      Effect.all(
        { args: decoded(endpoint.service.args)(args), cursor: cursorOfTexts(endpoint, cursor) },
        { concurrency: 1 },
      ),
    ),
  );
