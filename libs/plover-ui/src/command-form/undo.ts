import { defineMessages } from "@r_masseater/plover-model/i18n";
import { Confirmation, confirmed } from "@r_masseater/plover-model/remote-service";
import { Array as Arr, Duration, Effect, Option, Predicate, Schema, Stream } from "effect";
import { Command, Router, Subscription, UiSchema } from "effect/ui";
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
  Leaving: { attempt: Router.Attempt },
  Sent: {},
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

/** @hime5 plover.design-system.undo.sent-message */
const sentMessage = UndoMessage.Sent();

/** @hime5 plover.design-system.undo.sent */
const sent = Subscription.make("plover/undo-sent", Stream.make(sentMessage));

/** @hime5 plover.design-system.undo.leave-key */
const LEAVE_KEY = "plover/undo-leave";

/** @hime5 plover.design-system.undo.committed */
const committed = UndoEvents.Committed({ confirmation: confirmed });

/** @stability experimental */
export const UndoNotice = Html.component({
  name: "PloverUndoNotice",
  props: Schema.Struct({ open: Schema.Boolean, busy: Schema.Boolean, label: Schema.String }),
  model: Schema.Struct({ leaving: Schema.optional(Router.Attempt) }),
  message: UndoMessage,
  events: UndoEvents,
}).make({
  init: () => ({}),
  update: {
    ClickedUndo: (step) => step.emit(UndoEvents.Undone()),
    Elapsed: (step) => step.emit(committed),
    Leaving: (step, { attempt }) => {
      const waiting = step.set({ leaving: attempt });
      if (step.props.open) {
        return waiting.emit(committed);
      }
      return waiting;
    },
    Sent: (step) =>
      Option.match(Option.fromUndefinedOr(step.model.leaving), {
        onNone: () => step.model,
        onSome: (attempt) => step.set({}).run(Router.Retry.make({ attempt }).pipe(Command.asNoop)),
      }),
  },
  subscriptions: ({ props: { open, busy }, model: { leaving } }) => {
    const isLeaving = Predicate.isNotUndefined(leaving);
    const isWaiting = open || busy;
    return [
      open && !isLeaving && elapsed,
      isWaiting && Router.blocked(LEAVE_KEY, (attempt) => UndoMessage.Leaving({ attempt })),
      isLeaving && !isWaiting && sent,
    ];
  },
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
