import { LIVE_MARKER } from "@r_masseater/plover-ui/live-marker.ts";
import { Effect, Layer, Schema } from "effect";
import type { Cause } from "effect";
import type { Component, View } from "effect/ui";
import { HtmlHydrate } from "effect/ui/html";
import type { BrowserHost, Html } from "effect/ui/html";

/** @hime5 plover.rendered-page.state */
const STATE = "#state";

/** @hime5 plover.rendered-page.container */
const CONTAINER = "#app";

/**
 * @hime5 plover.rendered-page.site-state
 * @internal
 */
export const SiteState = Schema.StructWithRest(
  Schema.Struct({
    "~deferred": Schema.String.pipe(Schema.Array, Schema.optional),
    "~static": Schema.optional(Schema.Boolean),
    "~key": Schema.optional(Schema.String),
  }),
  [Schema.Record(Schema.String, Schema.Unknown)],
);

const decodeState = Schema.decodeUnknownEffect(Schema.fromJsonString(SiteState));

/**
 * @hime5 plover.hydrate-page.rendered-page.rendered-page
 * @internal
 */
export interface RenderedPage {
  readonly container: Element;
  readonly text: string;
  readonly state: typeof SiteState.Type;
}

/**
 * @hime5 plover.rendered-page.rendered-page
 * @internal
 */
export const renderedPage: Effect.Effect<
  RenderedPage,
  Schema.SchemaError | Cause.NoSuchElementError
> = Effect.gen(function* page() {
  const stateText = yield* Effect.fromNullishOr(document.querySelector(STATE));
  const container = yield* Effect.fromNullishOr(document.querySelector(CONTAINER));
  const text = stateText.textContent;
  const state = yield* decodeState(text);
  return { container, text, state };
});

/** @hime5 plover.rendered-page.marked-live */
const markedLive = Effect.sync(() => {
  document.documentElement.setAttribute(LIVE_MARKER, "");
});

/** @internal */
export const hydrationOf = <
  Name extends string,
  Props,
  Model,
  Msg,
  Events,
  Services,
  Elements extends View.Elements,
  PropsError,
  PropsServices,
  ReadError,
>(
  app: Component.Members<Name, Props, Model, Msg, Events, Services, Elements, unknown> &
    BrowserHost.HtmlRoot<Elements>,
  props: Effect.Effect<Props, PropsError, PropsServices>,
  read: Effect.Effect<RenderedPage, ReadError>,
): Layer.Layer<never, PropsError | ReadError, Exclude<Services | PropsServices, Html.Host>> =>
  Layer.unwrap(
    read.pipe(
      Effect.map(({ container, state }) =>
        Layer.tap(HtmlHydrate.hydrate(app, props, container, state), () => markedLive),
      ),
    ),
  );
