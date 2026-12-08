import { writesFromAnotherSite } from "@r_masseater/masseater-utils/security-headers/request";
import { Effect, Option, pipe } from "effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

const FORBIDDEN = 403;

const isWebRequest = (source: object): source is Request => source instanceof Request;

const fromAnotherSite = (request: HttpServerRequest.HttpServerRequest): boolean =>
  pipe(Option.liftPredicate(request.source, isWebRequest), Option.exists(writesFromAnotherSite));

/** @internal */
export const sameOriginOnly = HttpRouter.middleware((handle) =>
  pipe(
    HttpServerRequest.HttpServerRequest,
    Effect.flatMap((request) => {
      if (fromAnotherSite(request)) {
        return Effect.succeed(HttpServerResponse.empty({ status: FORBIDDEN }));
      }
      return handle;
    }),
  ),
);
