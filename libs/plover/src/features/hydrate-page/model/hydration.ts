import { Router } from "@effect/ui";
import type { View } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { hydrationOf, renderedPage } from "@masseater.dev/effect-ui/site-client";
import type { RenderedPage } from "@masseater.dev/effect-ui/site-client";
import { Effect, String as Str } from "effect";
import type { Cause, Layer, Schema } from "effect";

import type { App, AppServices } from "#/shared/model/index.ts";

import { ssrReport } from "./ssr-report.ts";

const reported = ({ text, state }: RenderedPage): Effect.Effect<void> => {
  const { deferredQueries, deferredLayers, static: prerendered } = ssrReport(state);
  return Effect.annotateCurrentSpan({
    "plover.ssr.state_bytes": Str.length(text),
    "plover.ssr.deferred_query_count": deferredQueries.length,
    "plover.ssr.deferred_queries": deferredQueries,
    "plover.ssr.deferred_layers": deferredLayers,
    "plover.ssr.static": prerendered,
  });
};

const reportedPage = renderedPage.pipe(Effect.tap(reported), Effect.withSpan("plover.hydrate"));

/** @internal */
export const hydrated = <
  Name extends string,
  Model,
  Msg,
  Events,
  Elements extends View.Elements,
  Routes extends Router.Routes,
>({
  root,
  routes,
}: App<Name, Model, Msg, Events, Elements, Routes>): Layer.Layer<
  never,
  Schema.SchemaError | Cause.NoSuchElementError,
  Exclude<AppServices, Html.Host>
> => hydrationOf(root, Router.props(routes), reportedPage);
