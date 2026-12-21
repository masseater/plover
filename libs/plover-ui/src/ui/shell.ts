import { directionOf } from "@r_masseater/plover-model/i18n/index.ts";
import type { Localization } from "@r_masseater/plover-model/i18n/index.ts";
import type {
  AppServices,
  Held,
  ShellMsg,
  TransitionTypes,
} from "@r_masseater/plover-model/model/index.ts";
import { traceIdOf } from "@r_masseater/plover-model/server-failures/index.ts";
import { Schema, Stream } from "effect";
import { Router, Subscription, UiSchema, Component } from "effect/ui";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { Toaster } from "effect/ui/kit";

import { AppFrame, FailedPage } from "#/design-system/index.ts";

import type { Content } from "./root.ts";
import { shellHead, shownLocale } from "./shell-head.ts";
import type { HeadParts } from "./shell-head.ts";

/** @internal */
export interface ShellParts<Route extends Readonly<{ _tag: string }>> extends HeadParts<Route> {
  readonly content: Content<Route>;
  readonly prefetch: Router.PrefetchMap<Router.Routes>;
  readonly transitionTypes: TransitionTypes<Route> | undefined;
}

/** @internal */
export type Shell<Route> = Component.Component<
  "Plover",
  { readonly route: Held<Route> },
  { readonly route: Held<Route>; readonly failed: boolean; readonly online: boolean },
  ShellMsg<Route>,
  never,
  AppServices,
  Html.Elements
>;

const NO_TRANSITION_TYPES = (): readonly string[] => [];

/** @hime5 plover.shell.connection */
const CONNECTION = "plover/connection";

const connectionChanges = (): Stream.Stream<boolean> =>
  Stream.mergeAll(
    [
      Stream.fromEventListener(globalThis, "online").pipe(Stream.as(true)),
      Stream.fromEventListener(globalThis, "offline").pipe(Stream.as(false)),
    ],
    { concurrency: "unbounded" },
  ).pipe(Stream.prepend([globalThis.navigator.onLine]));

const connection = <Msg>(toMessage: (online: boolean) => Msg): Subscription.Subscription<Msg> =>
  Subscription.make(CONNECTION, Stream.suspend(connectionChanges).pipe(Stream.map(toMessage)));

const frameOf = <Msg>(
  html: Html.H<Msg>,
  { i18n, online }: Readonly<{ i18n: Localization; online: boolean }>,
  shown: () => View.Content<Msg, AppServices>,
): View.Content<Msg, AppServices | Toaster> =>
  AppFrame(html, { direction: directionOf(shownLocale(i18n)), online, content: shown() });

/** @internal */
export const shellOf = <Route extends Readonly<{ _tag: string }>>({
  content,
  prefetch,
  routes,
  site,
  theme,
  i18n,
  headOf,
  visibility,
  transitionTypes = NO_TRANSITION_TYPES,
}: ShellParts<Route>): Shell<Route> => {
  const ShellMessage = UiSchema.TaggedEnum({
    ChangedRoute: { route: routes },
    ChangedConnection: { online: Schema.Boolean },
    Failed: {},
  });
  return Html.component({
    name: "Plover",
    props: Schema.Struct({ route: routes }),
    model: Schema.Struct({ route: routes, failed: Schema.Boolean, online: Schema.Boolean }),
    message: ShellMessage,
  })
    .make({
      init: ({ props }) => ({ route: props.route, failed: false, online: true }),
      update: {
        ChangedRoute: (step, { route }) =>
          step
            .set({ ...step.model, route, failed: false })
            .viewTransition(transitionTypes(step.model.route, route)),
        ChangedConnection: (step, { online }) => step.evolve({ online }),
        Failed: (step) => step.set({ ...step.model, failed: true }),
      },
      subscriptions: ({ model }) => [
        Router.subscription(routes, model.route, (route) => ShellMessage.ChangedRoute({ route })),
        Router.prefetch<Router.Routes, typeof prefetch>(routes, prefetch),
        connection((online) => ShellMessage.ChangedConnection({ online })),
      ],
      head: ({ model }) =>
        shellHead({ site, theme, i18n, visibility, routes, headOf }, model.route),
      view: (html, model) =>
        frameOf(html, { i18n, online: model.online }, () =>
          content(html, model.route, {
            onFailure: () => ShellMessage.Failed(),
            fallback: ({ cause }) => FailedPage(html, { traceId: traceIdOf(cause) }),
          }),
        ),
    })
    .pipe(Component.provide(Toaster.layer));
};
