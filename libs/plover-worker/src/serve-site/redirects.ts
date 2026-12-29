import { pagePath } from "@r_masseater/plover-model/model/index.ts";
import type { AnyApp, Public } from "@r_masseater/plover-model/model/index.ts";
import { Array as Arr, Effect, Option, Record as Rec, pipe } from "effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import { problemAnswer } from "#/answer-problem/index.ts";
import { base } from "#/remotes/index.ts";

/** @hime5 plover.redirects.permanent */
const PERMANENT = 308;

/** @hime5 plover.redirects.gone-status */
const GONE = 410;

/** @hime5 plover.redirects.cache */
const CACHE = { "cache-control": "public, max-age=86400" };

/** @hime5 plover.redirects.served */
const served = pagePath(base);

const movedTo = (to: string): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.empty({ status: PERMANENT, headers: { ...CACHE, location: served(to) } });

const moved = ([from, to]: readonly [string, string]): HttpRouter.Route =>
  HttpRouter.route("GET", served(from), Effect.succeed(movedTo(to)));

const retired = (path: string): HttpRouter.Route =>
  HttpRouter.route(
    "GET",
    served(path),
    HttpServerRequest.HttpServerRequest.pipe(
      Effect.flatMap(({ url }) =>
        problemAnswer(GONE, url, "This page was removed and has no replacement"),
      ),
    ),
  );

const routesOf = ({ redirects = {}, gone = [] }: Public): readonly HttpRouter.Route[] => [
  ...pipe(Rec.toEntries(redirects), Arr.map(moved)),
  ...pipe(gone, Arr.map(retired)),
];

/** @internal */
export const retiredRoutes = ({ visibility }: AnyApp): readonly HttpRouter.Route[] =>
  pipe(
    Option.liftPredicate(visibility, (shown): shown is Public => shown !== "private"),
    Option.map(routesOf),
    Option.getOrElse((): readonly HttpRouter.Route[] => []),
  );
