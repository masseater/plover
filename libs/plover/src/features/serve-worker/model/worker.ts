import type { Router, View } from "@effect/ui";
import { Layer, Option, pipe } from "effect";
import type { HttpRouter } from "effect/http";

import { registryLayer } from "#/shared/atom/index.ts";
import { implementations } from "#/shared/implementations/index.ts";
import type { Needs } from "#/shared/model/index.ts";

import { workerOf } from "./declaration.ts";
import type { PloverWorker } from "./declaration.ts";
import { frameworkLayer } from "./framework-layer.ts";
import { pagesLayer } from "./pages.ts";
import type { Pages } from "./pages.ts";

/** @stability experimental */
export interface ServerOptions<
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
  LayerError,
  HttpError,
> {
  readonly pages?: Pages<Name, Model, Msg, Events, Elements, Routes>;
  readonly http?: Layer.Layer<never, HttpError, HttpRouter.HttpRouter | Needs>;
  readonly layer: Layer.Layer<Needs, LayerError>;
}

/** @stability experimental */
export const server = <
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
  LayerError,
  HttpError = never,
>(
  options: ServerOptions<Name, Model, Msg, Events, Elements, Routes, LayerError, HttpError>,
): PloverWorker => {
  const pages = pipe(Option.fromNullishOr(options.pages), Option.map(pagesLayer), Option.toArray);
  const http = Option.toArray(Option.fromNullishOr(options.http));
  const served = Layer.mergeAll(registryLayer, ...implementations);
  return workerOf(
    Layer.mergeAll(frameworkLayer, ...pages, ...http).pipe(
      Layer.provide(served),
      Layer.provide(options.layer),
      Layer.orDie,
    ),
  );
};
