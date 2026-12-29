import { guardOf } from "@r_masseater/plover-model/access";
import { defineMessages } from "@r_masseater/plover-model/i18n";
import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { Option, Schema } from "effect";
import { Command, Router, UiSchema } from "effect/ui";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";

import { ConfirmDialog } from "#/ask-first/index.ts";
import { Button, Form } from "#/draw-parts/index.ts";
import { Cluster, Stack } from "#/layout/index.ts";
import { flagged } from "#/mark-element/index.ts";
import { formToolAttributes } from "#/webmcp/index.ts";

/**
 * @hime5 plover.design-system.command-form.leave-messages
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

/** @hime5 plover.design-system.command-form.leave-message */
const LeaveMessage = UiSchema.TaggedEnum({
  Leaving: { attempt: Router.Attempt },
  Stayed: {},
  Left: {},
});

/** @hime5 plover.design-system.command-form.leave-key */
const LEAVE_KEY = "plover/leave-guard";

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
    Left: (step) =>
      Option.match(Option.fromUndefinedOr(step.model.leaving), {
        onNone: () => step.model,
        onSome: (attempt) =>
          step.set({ released: true }).run(Router.Retry.make({ attempt }).pipe(Command.asNoop)),
      }),
  },
  subscriptions: ({ props, model }) => [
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

/** @stability experimental */
export const CommandForm = <Msg, Args, Group extends string>(
  html: Html.H<Msg>,
  options: Readonly<{
    command: Command.Definition<Args, unknown, boolean, unknown, Group>;
    submit: LocalizedText;
    dirty: boolean;
    key?: string;
    onSubmit: (fields: Readonly<Record<string, string>>) => Msg;
    children: View.Children<Msg, never>;
  }>,
): View.Content<Msg, Router.Router | Router.Retry> => {
  const busy = html.isRunning(options.command);
  return Form(html, {
    key: options.key,
    onEmit: ({ fields }) =>
      Option.getOrUndefined(Option.liftPredicate(options.onSubmit(fields), () => !busy)),
    view: (form) =>
      Stack(form.root(html.form), { gap: "md" })
        .attr("data-busy", flagged(busy))
        .attrs(formToolAttributes(options.command, guardOf(options.command)))
        .children(
          ...options.children,
          Cluster(html.div, { justify: "end" }).children(
            Button(html, { props: { type: "submit", disabled: busy } }).children(options.submit),
          ),
          LeaveGuard(html, { props: { dirty: options.dirty } }),
        ),
  });
};
