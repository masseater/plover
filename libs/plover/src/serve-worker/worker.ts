import { Array as Arr, Layer, Option, pipe } from "effect";
import type { HttpRouter } from "effect/http";

import { registryLayer } from "#/atom/index.ts";
import { apps, implementations } from "#/implementations/index.ts";
import type { Needs } from "#/model/index.ts";

import { workerOf } from "./declaration.ts";
import type { PloverWorker } from "./declaration.ts";
import { frameworkLayer } from "./framework-layer.ts";
import { loginRoutes } from "./login-routes.ts";
import { pagesLayer } from "./pages.ts";
import { loginGuarded } from "./private-guard.ts";

/** @stability experimental */
export type ServerProvides<LayerError> = Layer.Layer<Needs, LayerError>;

/** @stability experimental */
export type ServerRoutes<HttpError> = Layer.Layer<never, HttpError, HttpRouter.HttpRouter | Needs>;

/** @stability experimental */
export type ServerOptions<LayerError, HttpError> = ([Needs] extends [never]
  ? { readonly layer?: ServerProvides<LayerError> }
  : { readonly layer: ServerProvides<LayerError> }) & { readonly http?: ServerRoutes<HttpError> };

interface Parts<LayerError, HttpError> {
  readonly layer?: ServerProvides<LayerError> | undefined;
  readonly http?: ServerRoutes<HttpError> | undefined;
}

const routesOf = <HttpError>(http: ServerRoutes<HttpError> | undefined): ServerRoutes<HttpError> =>
  pipe(
    Option.fromUndefinedOr(http),
    Option.getOrElse((): ServerRoutes<HttpError> => Layer.empty),
  );

const neededOf = <LayerError>(
  layer: ServerProvides<LayerError> | undefined,
): Layer.Layer<Needs, LayerError> =>
  Layer.mergeAll(Layer.empty, ...Option.toArray(Option.fromUndefinedOr(layer)));

/** @hime5 plover.worker.served-layer */
const servedLayer = Layer.mergeAll(registryLayer, ...implementations);

/** @hime5 plover.worker.login-page */
const loginPage = pipe(
  apps,
  Arr.findFirst((app) => Option.fromUndefinedOr(app.login)),
  Option.map(({ path }) => path),
);

/** @hime5 plover.worker.is-private */
const isPrivate = pipe(
  apps,
  Arr.some((app) => app.visibility === "private"),
);

const guarded = loginGuarded(loginPage, isPrivate);

const workerFrom = <LayerError, HttpError>({
  layer,
  http,
}: Parts<LayerError, HttpError>): PloverWorker => {
  const routes = Layer.mergeAll(
    frameworkLayer,
    loginRoutes(Option.isSome(loginPage)),
    pagesLayer,
    routesOf(http),
  );
  const needed = neededOf(layer);
  return workerOf(
    routes.pipe(Layer.provide(servedLayer), Layer.provide(needed), Layer.orDie),
    guarded,
  );
};

/** @stability experimental */
export const server = <LayerError = never, HttpError = never>(
  options: ServerOptions<LayerError, HttpError>,
): PloverWorker => workerFrom(options);
