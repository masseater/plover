import type {
  AppServices,
  Held,
  ShellModel,
  ShellMsg,
  TransitionTypes,
} from "@r_masseater/plover-model/app-definition";
import { Layer, Option, Schema } from "effect";
import { Command, Router, UiSchema, Component } from "effect/ui";
import { Html } from "effect/ui/html";

import { frameServices } from "#/app-frame/index.ts";

import { AwaitPage, arriving, isHere } from "./arriving-page.ts";
import type { ChunkOf } from "./arriving-page.ts";
import { connection } from "./connection.ts";
import { shellHead } from "./shell-head.ts";
import type { HeadParts } from "./shell-head.ts";
import { shellView } from "./shell-view.ts";
import type { ViewParts } from "./shell-view.ts";

/** @internal */
export interface ShellParts<Route extends Readonly<{ _tag: string }>>
  extends HeadParts<Route>, Pick<ViewParts<Route>, "content"> {
  readonly chunkOf: ChunkOf;
  readonly prefetch: Router.PrefetchMap<Router.Routes>;
  readonly transitionTypes: TransitionTypes<Route> | undefined;
}

/** @internal */
export type Shell<Route> = Component.Component<
  "Plover",
  { readonly route: Held<Route> },
  ShellModel<Route>,
  ShellMsg<Route>,
  never,
  AppServices,
  Html.Elements
>;

const NO_TRANSITION_TYPES = (): readonly string[] => [];

const movedTo = <Route>(model: ShellModel<Route>, route: Held<Route>): ShellModel<Route> => ({
  ...model,
  route,
  next: Option.none(),
  failed: false,
});

const heldRoute = <Route>({ route, next }: ShellModel<Route>): Held<Route> =>
  Option.getOrElse(next, () => route);

/** @internal */
export const shellOf = <Route extends Readonly<{ _tag: string }>>(
  parts: ShellParts<Route>,
): Shell<Route> => {
  const { chunkOf, prefetch, routes, transitionTypes = NO_TRANSITION_TYPES } = parts;
  const flags = { failed: Schema.Boolean, online: Schema.Boolean };
  const services = Layer.mergeAll(frameServices, arriving(chunkOf));
  const ShellMessage = UiSchema.TaggedEnum({
    ChangedRoute: { route: routes },
    ArrivedPage: {},
    ChangedConnection: { online: Schema.Boolean },
    Failed: {},
  });
  return Html.component({
    name: "Plover",
    props: Schema.Struct({ route: routes }),
    model: Schema.Struct({ route: routes, next: Schema.Option(routes), ...flags }),
    message: ShellMessage,
  })
    .make({
      init: ({ props }) => ({ ...props, next: Option.none(), failed: false, online: true }),
      update: {
        ChangedRoute: (step, { route }) => {
          if (isHere(chunkOf, route)) {
            const types = transitionTypes(step.model.route, route);
            return step.set(movedTo(step.model, route)).viewTransition(types);
          }
          const waiting = Command.map(AwaitPage.make({ route }), () => ShellMessage.ArrivedPage());
          return step.set({ ...step.model, next: Option.some(route) }).run(waiting);
        },
        ArrivedPage: (step) => {
          const route = heldRoute(step.model);
          const types = transitionTypes(step.model.route, route);
          return step.set(movedTo(step.model, route)).viewTransition(types);
        },
        ChangedConnection: (step, { online }) => step.evolve({ online }),
        Failed: (step) => step.set({ ...step.model, failed: true }),
      },
      subscriptions: ({ model }) => [
        Router.subscription(routes, heldRoute(model), (route) =>
          ShellMessage.ChangedRoute({ route }),
        ),
        Option.isSome(model.next) && Router.unsettled,
        Router.prefetch<Router.Routes, typeof prefetch>(routes, prefetch),
        connection((online) => ShellMessage.ChangedConnection({ online })),
      ],
      head: ({ model }) => shellHead(parts, model.route),
      view: (html, model) => shellView(parts)(html, model, () => ShellMessage.Failed()),
    })
    .pipe(Component.provide(services));
};
