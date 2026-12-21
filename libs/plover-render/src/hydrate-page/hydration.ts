import type { Localization } from "@r_masseater/plover-model/i18n/index.ts";
import { setPageLocale } from "@r_masseater/plover-model/i18n/index.ts";
import type { App, AppServices } from "@r_masseater/plover-model/model/index.ts";
import { Effect, String as Str } from "effect";
import type { Cause, Layer, Schema } from "effect";
import { Router } from "effect/ui";
import type { Html } from "effect/ui/html";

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

const localeSetter =
  ({ locales, defaultLocale }: Localization) =>
  (): void => {
    setPageLocale(locales, defaultLocale);
  };

/** @internal */
export const hydrated = <Shown extends Readonly<{ _tag: string }>>({
  root,
  routes,
  i18n,
  preload = (): Effect.Effect<void> => Effect.void,
}: App<Shown>): Layer.Layer<
  never,
  Schema.SchemaError | Cause.NoSuchElementError,
  Exclude<AppServices, Html.Host>
> => {
  const props = Effect.sync(localeSetter(i18n)).pipe(
    Effect.andThen(Router.props(routes)),
    Effect.tap(({ route }) => preload(route)),
  );
  return hydrationOf(root, props, reportedPage);
};
