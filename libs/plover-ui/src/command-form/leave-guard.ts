import { defineMessages } from "@r_masseater/plover-model/i18n";
import { Effect, Option, Schema, Stream, pipe } from "effect";
import { Command, Router, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { ConfirmDialog } from "#/ask-first/index.ts";

/**
 * @hime5 plover.design-system.leave-guard.leave-messages
 * @internal
 */
export const leaveMessages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    title: { en: "Leave without saving?", ja: "保存せずに移動しますか？" },
    description: {
      en: "What you entered on this page will be lost.",
      ja: "このページで入力した内容は失われます。",
    },
    leave: { en: "Leave", ja: "移動する" },
  },
});

/** @hime5 plover.design-system.leave-guard.leave-message */
const LeaveMessage = UiSchema.TaggedEnum({
  Leaving: { attempt: Router.Attempt },
  Stayed: {},
  Left: {},
  Arrived: {},
});

/** @hime5 plover.design-system.leave-guard.leave-key */
const LEAVE_KEY = "plover/leave-guard";

/** @hime5 plover.design-system.leave-guard.arrival-key */
const ARRIVAL_KEY = "plover/leave-guard/arrival";

const arrivals = (): Stream.Stream<typeof LeaveMessage.Type, never, Router.Router> =>
  pipe(
    Router.Router,
    Effect.map(({ changes }) => changes),
    Stream.unwrap,
    Stream.map(() => LeaveMessage.Arrived()),
  );

/** @internal */
export const LeaveGuard = Html.component({
  name: "PloverLeaveGuard",
  props: Schema.Struct({ dirty: Schema.Boolean }),
  model: Schema.Struct({ leaving: Schema.optional(Router.Attempt), released: Schema.Boolean }),
  message: LeaveMessage,
}).make({
  init: () => ({ released: false }),
  update: {
    Leaving: (step, { attempt }) => step.set({ leaving: attempt, released: false }),
    Stayed: () => ({ released: false }),
    Arrived: (step) => step.evolve({ released: false }),
    Left: (step) =>
      Option.match(Option.fromUndefinedOr(step.model.leaving), {
        onNone: () => step.model,
        onSome: (attempt) =>
          step.set({ released: true }).run(Router.Retry.make({ attempt }).pipe(Command.asNoop)),
      }),
  },
  subscriptions: ({ props, model }) => [
    Subscription.make(ARRIVAL_KEY, arrivals()),
    props.dirty &&
      !model.released &&
      Router.blocked(LEAVE_KEY, (attempt) => LeaveMessage.Leaving({ attempt })),
  ],
  view: (html, model) =>
    ConfirmDialog(html, {
      open: Option.isSome(Option.fromUndefinedOr(model.leaving)),
      title: leaveMessages.text("title"),
      description: leaveMessages.text("description"),
      confirm: leaveMessages.text("leave"),
      onConfirm: () => LeaveMessage.Left(),
      onCancel: LeaveMessage.Stayed(),
    }),
});
