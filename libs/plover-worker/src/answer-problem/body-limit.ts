import { guardOf } from "@r_masseater/plover-model/access.ts";
import { LimitExceeded } from "@r_masseater/plover-model/limit-errors.ts";
import { DEFAULT_MAX_BODY_BYTES, maxBodyBytesOf } from "@r_masseater/plover-model/limits.ts";
import { Effect, Number as Num, Option, Schema, pipe } from "effect";
import { HttpRouter, HttpServerRequest } from "effect/http";
import type { HttpServerResponse } from "effect/http";

import { problemAnswer, refusalAnswer } from "./problem-details.ts";

const taggedError = Schema.TaggedError;

/** @internal */
export class BadArgs extends taggedError<BadArgs, { readonly brand: unique symbol }>()(
  "BadArgs",
  {},
  { identifier: "BadArgs" },
) {}

/** @hime5 plover.body-limit.bad */
const BAD = 400;

/** @hime5 plover.body-limit.bad-args */
const BAD_ARGS = "The arguments do not fit the service's schema";

/** @internal */
export const oversized = (request: HttpServerRequest.HttpServerRequest, max: number): boolean =>
  pipe(
    Option.fromNullishOr(request.headers["content-length"]),
    Option.flatMap(Num.parse),
    Option.exists((bytes) => bytes > max),
  );

const bytesOf = (text: string): number => new TextEncoder().encode(text).byteLength;

/**
 * @hime5 plover.body-limit.too-large
 * @internal
 */
export const tooLarge = LimitExceeded.make({ kind: "body" });

/**
 * @hime5 plover.body-limit.body-limited
 * @internal
 */
export const bodyLimited = HttpRouter.middleware((handle) =>
  HttpServerRequest.HttpServerRequest.pipe(
    Effect.flatMap((request) => {
      if (oversized(request, DEFAULT_MAX_BODY_BYTES)) {
        return refusalAnswer(request.url, tooLarge);
      }
      return handle;
    }),
  ),
);

const maxBodyOf = (service: unknown): number =>
  pipe(
    guardOf(service),
    Option.flatMap(({ limits }) => Option.fromUndefinedOr(limits)),
    Option.match({ onNone: () => DEFAULT_MAX_BODY_BYTES, onSome: maxBodyBytesOf }),
  );

const withinBody =
  (max: number) =>
  (text: string): Effect.Effect<string, LimitExceeded> => {
    if (bytesOf(text) > max) {
      return Effect.fail(tooLarge);
    }
    return Effect.succeed(text);
  };

/** @internal */
export const postedText = (
  service: unknown,
  request: HttpServerRequest.HttpServerRequest,
): Effect.Effect<string, BadArgs | LimitExceeded> => {
  const max = maxBodyOf(service);
  if (oversized(request, max)) {
    return Effect.fail(tooLarge);
  }
  return request.text.pipe(
    Effect.mapError(() => BadArgs.make()),
    Effect.flatMap(withinBody(max)),
  );
};

/** @internal */
export const inputRefused =
  (request: HttpServerRequest.HttpServerRequest) =>
  (refused: BadArgs | LimitExceeded): Effect.Effect<HttpServerResponse.HttpServerResponse> => {
    if (Schema.is(LimitExceeded)(refused)) {
      return refusalAnswer(request.url, refused);
    }
    return problemAnswer(BAD, request.url, BAD_ARGS);
  };
