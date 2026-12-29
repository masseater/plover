import { appGraphOf } from "@r_masseater/plover-model/app-graph";
import {
  PRERENDER_HEADER,
  PRERENDER_HOST,
  prerenderPath,
} from "@r_masseater/plover-model/framework-paths";
import { Effect, Layer } from "effect";
import { Headers, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";
import type { HttpBody } from "effect/http";
import { HtmlServer } from "effect/ui/html";

import { apps } from "#/implementations/index.ts";
import { base, services } from "#/remotes/index.ts";

import { listingOf } from "./prerender-listing.ts";

/** @hime5 plover.prerender-route.not-found */
const NOT_FOUND = 404;

const isBuilding = ({ headers, originalUrl }: HttpServerRequest.HttpServerRequest): boolean =>
  Headers.has(headers, PRERENDER_HEADER) &&
  URL.canParse(originalUrl) &&
  new URL(originalUrl).hostname === PRERENDER_HOST;

/** @hime5 plover.prerender-route.prerendering */
const prerendering: Effect.Effect<boolean, never, HttpServerRequest.HttpServerRequest> =
  HttpServerRequest.HttpServerRequest.pipe(Effect.map(isBuilding));

const answered = (
  on: boolean,
): Effect.Effect<HttpServerResponse.HttpServerResponse, HttpBody.HttpBodyError> => {
  if (on) {
    return HttpServerResponse.json({ ...listingOf(apps), graph: appGraphOf(base, apps, services) });
  }
  return Effect.succeed(HttpServerResponse.empty({ status: NOT_FOUND }));
};

/** @hime5 plover.prerender-route.listed */
const listed = prerendering.pipe(Effect.flatMap(answered));

/** @hime5 plover.prerender-route.route */
const route = HttpRouter.route("GET", prerenderPath(base), Effect.orDie(listed));

/** @hime5 plover.prerender-route.static-pages */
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

/**
 * @hime5 plover.prerender-route.prerender-layer
 * @internal
 */
export const prerenderLayer = Layer.mergeAll(HttpRouter.addAll([route]), staticPages);
