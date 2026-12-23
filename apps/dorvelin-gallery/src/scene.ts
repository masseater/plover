import { Effect, Layer, Predicate, Schema, pipe } from "effect";
import type { Scope } from "effect";
import { UiSchema } from "effect/ui";
import type { View } from "effect/ui";
import { BrowserHost, Html } from "effect/ui/html";

export interface Changed<State> {
  readonly _tag: "Changed";
  readonly patch: Partial<State>;
}

/** @hime5 dorvelin-gallery.scene */
export type Scene = (container: Element) => Effect.Effect<void, never, Scope.Scope>;

/** @internal */
export const shownIn = <Shown, Failure>(
  mounted: Layer.Layer<Shown, Failure>,
): Effect.Effect<void, never, Scope.Scope> =>
  pipe(Layer.build(mounted), Effect.orDie, Effect.asVoid);

/** @internal */
export interface SceneOptions<State> {
  readonly init: State;
  readonly refuses?: (patch: Partial<State>) => boolean;
  readonly view: (
    html: Html.H<Changed<State>>,
    state: State,
    set: (patch: Partial<State>) => Changed<State>,
  ) => View.Content<Changed<State>>;
}

export const scene = <State extends object>({
  init,
  refuses = (): boolean => false,
  view,
}: SceneOptions<State>): Scene => {
  const Model = Schema.declare((value: unknown): value is State => Predicate.isObject(value));
  const Patch = Schema.declare((value: unknown): value is Partial<State> =>
    Predicate.isObject(value),
  );
  const Message = UiSchema.TaggedEnum({ Changed: { patch: Patch } });
  const Stage = Html.component({
    name: "Stage",
    model: Schema.Struct({ state: Model }),
    message: Message,
  }).make({
    init: () => ({ state: init }),
    update: {
      Changed: (step, { patch }) => {
        if (refuses(patch)) {
          return step.model;
        }
        return { state: { ...step.model.state, ...patch } };
      },
    },
    view: (html, model) => view(html, model.state, (patch) => Message.Changed({ patch })),
  });
  return (container) => shownIn(BrowserHost.mount(Stage, {}, container));
};

/** @hime5 dorvelin-gallery.silence */
const SILENCE: { readonly message?: undefined } = {};

/** @internal */
export const unheard = (): undefined => {
  const { message } = SILENCE;
  return message;
};

/** @internal */
export const opening = <Msg>(
  set: (patch: { readonly open: boolean }) => Msg,
): { readonly RequestedOpen: () => Msg; readonly RequestedClose: () => Msg } => ({
  RequestedOpen: () => set({ open: true }),
  RequestedClose: () => set({ open: false }),
});
