import { writesFromAnotherSite } from "@r_masseater/workers-otel/security-headers/request";
import { Effect, Option, pipe } from "effect";
import { HttpRouter, HttpServerRequest } from "effect/http";

import { problemAnswer } from "./problem-details.ts";

/** @hime5 plover.same-origin.forbidden */
const FORBIDDEN = 403;

/** @hime5 plover.same-origin.cross-site */
const CROSS_SITE = "Another site may not call this app";

/** @hime5 plover.same-origin.own-sites */
const OWN_SITES: ReadonlySet<string> = new Set(["same-origin", "none"]);

const isWebRequest = (source: object): source is Request => source instanceof Request;

const fetchedFromAnotherSite = (request: HttpServerRequest.HttpServerRequest): boolean =>
  pipe(
    Option.fromNullishOr(request.headers["sec-fetch-site"]),
    Option.exists((site) => !OWN_SITES.has(site)),
  );

const fromAnotherSite = (request: HttpServerRequest.HttpServerRequest): boolean =>
  fetchedFromAnotherSite(request) ||
  pipe(Option.liftPredicate(request.source, isWebRequest), Option.exists(writesFromAnotherSite));

/**
 * @hime5 plover.same-origin.same-origin-only
 * @internal
 */
export const sameOriginOnly = HttpRouter.middleware((handle) =>
  pipe(
    HttpServerRequest.HttpServerRequest,
    Effect.flatMap((request) => {
      if (fromAnotherSite(request)) {
        return problemAnswer(FORBIDDEN, request.url, CROSS_SITE);
      }
      return handle;
    }),
  ),
);
