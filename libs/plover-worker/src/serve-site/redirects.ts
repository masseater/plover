import { pagePath } from "@r_masseater/plover-model/app-definition";
import type { App, Public } from "@r_masseater/plover-model/app-definition";
import { Array as Arr, Effect, Option, Record as Rec, String as Str, pipe } from "effect";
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

type Params = Effect.Success<typeof HttpRouter.params>;

const encoded = (value: string): string =>
  pipe(value, Str.split("/"), Arr.map(encodeURIComponent), Arr.join("/"));

const paramIn = (segment: string): Option.Option<string> => {
  if (Str.startsWith(":")(segment)) {
    return Option.some(Str.slice(":".length)(segment));
  }
  return Option.liftPredicate(segment, (text) => text === "*");
};

const filled =
  (params: Params) =>
  (segment: string): string =>
    pipe(
      paramIn(segment),
      Option.flatMap((name) => Option.fromUndefinedOr(params[name])),
      Option.match({ onNone: () => segment, onSome: encoded }),
    );

const movedTo = (
  to: string,
  params: Params,
  search: string,
): HttpServerResponse.HttpServerResponse => {
  const path = pipe(to, Str.split("/"), Arr.map(filled(params)), Arr.join("/"));
  const location = `${served(path)}${search}`;
  return HttpServerResponse.empty({ status: PERMANENT, headers: { ...CACHE, location } });
};

const searchOf = ({ url }: HttpServerRequest.HttpServerRequest): string =>
  new URL(url, "http://plover.invalid").search;

const moved = ([from, to]: readonly [string, string]): HttpRouter.Route =>
  HttpRouter.route("GET", served(from), (request) =>
    HttpRouter.params.pipe(Effect.map((params) => movedTo(to, params, searchOf(request)))),
  );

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
export const retiredRoutes = ({
  visibility,
}: Pick<App, "visibility">): readonly HttpRouter.Route[] =>
  pipe(
    Option.liftPredicate(visibility, (shown): shown is Public => shown !== "private"),
    Option.map(routesOf),
    Option.getOrElse((): readonly HttpRouter.Route[] => []),
  );
