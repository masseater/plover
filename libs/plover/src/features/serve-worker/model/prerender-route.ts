import { HtmlServer } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { Headers, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";
import type { HttpBody } from "effect/http";

import { apps } from "#/shared/implementations/index.ts";
import { base } from "#/shared/remotes/index.ts";

import { listingOf } from "./prerender-listing.ts";

const HEADER = "x-plover-prerender";

const NOT_FOUND = 404;

const prerendering: Effect.Effect<boolean, never, HttpServerRequest.HttpServerRequest> =
  HttpServerRequest.HttpServerRequest.pipe(
    Effect.map((request) => Headers.has(request.headers, HEADER)),
  );

const listing = listingOf(apps);

const answered = (
  on: boolean,
): Effect.Effect<HttpServerResponse.HttpServerResponse, HttpBody.HttpBodyError> => {
  if (on) {
    return HttpServerResponse.json(listing);
  }
  return Effect.succeed(HttpServerResponse.empty({ status: NOT_FOUND }));
};

const listed = prerendering.pipe(Effect.flatMap(answered));

const route = HttpRouter.route("GET", `${base}_prerender`, Effect.orDie(listed));

const staticPages = HttpRouter.middleware(
  (effect) =>
    prerendering.pipe(
      Effect.flatMap((on) => {
        if (on) {
          return Effect.provideService(effect, HtmlServer.Static, true);
        }
        return effect;
      }),
    ),
  { global: true },
);

/** @internal */
export const prerenderLayer = Layer.mergeAll(HttpRouter.addAll([route]), staticPages);
