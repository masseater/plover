import { Effect, String as Str } from "effect";
import type { Cause, Layer, Schema } from "effect";
import { Router } from "effect/ui";
import type { Html } from "effect/ui/html";

import type { App, AppServices } from "#/model/index.ts";

import { hydrationOf, renderedPage } from "./rendered-page.ts";
import type { RenderedPage } from "./rendered-page.ts";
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

/** @hime5 plover.hydration.reported-page */
const reportedPage = renderedPage.pipe(Effect.tap(reported), Effect.withSpan("plover.hydrate"));

/** @internal */
export const hydrated = <Shown extends Readonly<{ _tag: string }>>({
  root,
  routes,
  preload = (): Effect.Effect<void> => Effect.void,
}: App<Shown>): Layer.Layer<
  never,
  Schema.SchemaError | Cause.NoSuchElementError,
  Exclude<AppServices, Html.Host>
> =>
  hydrationOf(
    root,
    Router.props(routes).pipe(Effect.tap(({ route }) => preload(route))),
    reportedPage,
  );
