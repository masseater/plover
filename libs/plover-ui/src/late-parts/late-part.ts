import type { FrameServices } from "@r_masseater/plover-model/app-definition";
import { Function as Fn, Schema, Stream } from "effect";
import type { Effect } from "effect";
import type { Component } from "effect/ui";
import { Subscription, UiSchema, View } from "effect/ui";
import { Html } from "effect/ui/html";

import type { NoModel } from "#/plain/index.ts";

import { ONCE, arrivedAtLast } from "./arrival.ts";
import { deferred } from "./deferred-page.ts";

/** @hime5 plover.design-system.late-parts.overlay */
type Overlay = Component.Component<
  string,
  NoModel,
  NoModel,
  never,
  never,
  FrameServices,
  Html.Elements
>;

/**
 * @hime5 plover.late-part.late
 * @internal
 */
export interface Late {
  readonly name: string;
  readonly load: Effect.Effect<Overlay>;
  readonly wanted: Stream.Stream<boolean, never, FrameServices>;
}

/** @hime5 plover.late-part.model */
const LateModel = Schema.Struct({ here: Schema.Boolean });

/** @hime5 plover.late-part.message */
const LateMessage = UiSchema.TaggedEnum({ Arrived: {}, Failed: {} });

/** @hime5 plover.late-part.nothing */
const NOTHING = View.text("");

/** @internal */
export const latePart = ({
  name,
  load,
  wanted,
}: Late): Component.Component<
  string,
  NoModel,
  typeof LateModel.Type,
  typeof LateMessage.Type,
  never,
  FrameServices,
  Html.Elements
> => {
  const { component, chunk } = deferred(name, load);
  const arrival = wanted.pipe(
    Stream.filter(Fn.identity),
    Stream.take(ONCE),
    Stream.mapEffect(() => arrivedAtLast(chunk)),
    Stream.map(() => LateMessage.Arrived()),
  );
  const listening = [Subscription.make(`plover/late/${name}`, arrival)];
  return Html.component({ name: `Late${name}`, model: LateModel, message: LateMessage }).make({
    init: () => ({ here: false }),
    update: {
      Arrived: (step) => step.evolve({ here: true }),
      Failed: (step) => step.evolve({ here: false }),
    },
    subscriptions: () => listening,
    view: (html, { here }) => {
      if (!here) {
        return NOTHING;
      }
      return component(html, {
        onFailure: () => LateMessage.Failed(),
        fallback: () => NOTHING,
      });
    },
  });
};
