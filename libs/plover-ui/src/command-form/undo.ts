import { defineMessages } from "@r_masseater/plover-model/i18n";
import { Confirmation, confirmed } from "@r_masseater/plover-model/remote-service";
import { Array as Arr, Duration, Effect, Schema, Stream } from "effect";
import { Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Button } from "#/draw-parts/index.ts";
import { styled } from "#/mark-element/index.ts";

/**
 * @hime5 plover.design-system.undo.undo-messages
 * @internal
 */
export const undoMessages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    undo: { en: "Undo", ja: "元に戻す" },
  },
});

/** @hime5 plover.design-system.undo.undo-window */
const UNDO_WINDOW = Duration.fromInputUnsafe("5 seconds");

/** @hime5 plover.design-system.undo.undo-message */
const UndoMessage = UiSchema.TaggedEnum({
  ClickedUndo: {},
  Elapsed: {},
});

/**
 * @hime5 plover.design-system.undo.undo-events
 * @stability experimental
 */
export const UndoEvents = UiSchema.TaggedEnum({
  Undone: {},
  Committed: { confirmation: Confirmation },
});

/** @stability experimental */
export const undoEvents = (): typeof UndoEvents => UndoEvents;

/** @hime5 plover.design-system.undo.elapsed-message */
const elapsedMessage = UndoMessage.Elapsed();

/** @hime5 plover.design-system.undo.elapsed */
const elapsed = Subscription.make(
  "plover/undo-window",
  UNDO_WINDOW.pipe(Effect.sleep, Stream.fromEffect, Stream.as(elapsedMessage)),
);

/** @stability experimental */
export const UndoNotice = Html.component({
  name: "PloverUndoNotice",
  props: Schema.Struct({ open: Schema.Boolean, label: Schema.String }),
  model: Schema.Struct({}),
  message: UndoMessage,
  events: UndoEvents,
}).make({
  init: () => ({}),
  update: {
    ClickedUndo: (step) => step.emit(UndoEvents.Undone()),
    Elapsed: (step) => step.emit(UndoEvents.Committed({ confirmation: confirmed })),
  },
  subscriptions: ({ props }) => [props.open && elapsed],
  view: (html) => {
    const undo = Button(html, {
      variant: "outline",
      size: "sm",
      onPress: UndoMessage.ClickedUndo(),
    }).children(undoMessages.text("undo"));
    const label = html.p.children(html.props.label);
    const shown = Arr.filter([label, undo], () => html.props.open);
    return styled(html.div, "undo-notice", { role: "status" }).children(...shown);
  },
});
