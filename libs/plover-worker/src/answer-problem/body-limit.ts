import { guardOf } from "@r_masseater/plover-model/access";
import {
  LimitExceeded,
  DEFAULT_MAX_BODY_BYTES,
  maxBodyBytesOf,
} from "@r_masseater/plover-model/limits";
import { ByteSize, Effect, Option, Schema, pipe } from "effect";
import { HttpRouter, HttpServerError, HttpServerRequest } from "effect/http";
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

/**
 * @hime5 plover.body-limit.too-large
 * @internal
 */
export const tooLarge = LimitExceeded.make({ kind: "body" });

const isTooLarge = (failure: unknown): boolean =>
  HttpServerError.isHttpServerError(failure) &&
  failure.reason instanceof HttpServerError.RequestParseError &&
  failure.reason.reason === "BodyTooLarge";

const readsAtMost =
  (max: number) =>
  <Value, Failure, Needs>(
    reading: Effect.Effect<Value, Failure, Needs>,
  ): Effect.Effect<Value, Failure, Needs> =>
    Effect.provideService(reading, HttpServerRequest.MaxBodySize, ByteSize.bytes(max));

/**
 * @hime5 plover.body-limit.body-limited
 * @internal
 */
export const bodyLimited = HttpRouter.middleware((handle) =>
  HttpServerRequest.HttpServerRequest.pipe(
    Effect.flatMap(({ url }) =>
      handle.pipe(
        readsAtMost(DEFAULT_MAX_BODY_BYTES),
        Effect.catchDefect((defect) => {
          if (isTooLarge(defect)) {
            return refusalAnswer(url, tooLarge);
          }
          return Effect.die(defect);
        }),
      ),
    ),
  ),
);

const maxBodyOf = (service: unknown): number =>
  pipe(
    guardOf(service),
    Option.flatMap(({ limits }) => Option.fromUndefinedOr(limits)),
    Option.match({ onNone: () => DEFAULT_MAX_BODY_BYTES, onSome: maxBodyBytesOf }),
  );

/** @internal */
export const postedText = (
  service: unknown,
  { text }: HttpServerRequest.HttpServerRequest,
): Effect.Effect<string, BadArgs | LimitExceeded> =>
  text.pipe(
    readsAtMost(maxBodyOf(service)),
    Effect.mapError((failure) => {
      if (isTooLarge(failure)) {
        return tooLarge;
      }
      return BadArgs.make();
    }),
  );

/** @internal */
export const inputRefused =
  (request: HttpServerRequest.HttpServerRequest) =>
  (refused: BadArgs | LimitExceeded): Effect.Effect<HttpServerResponse.HttpServerResponse> => {
    if (Schema.is(LimitExceeded)(refused)) {
      return refusalAnswer(request.url, refused);
    }
    return problemAnswer(BAD, request.url, BAD_ARGS);
  };
