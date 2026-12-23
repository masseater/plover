import { agentMarks } from "@r_masseater/dorvelin/agent";
import { confirmed } from "@r_masseater/plover-model/confirmation.ts";
import type { Confirmed } from "@r_masseater/plover-model/confirmation.ts";
import { defineMessages } from "@r_masseater/plover-model/i18n/index.ts";
import type { LocalizedText } from "@r_masseater/plover-model/i18n/index.ts";
import { tones } from "@r_masseater/plover-theme/index.ts";
import { Option, Predicate } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { dialogCard } from "./dialog-card.ts";
import { AlertDialog, Button } from "./kit.ts";

/**
 * @hime5 plover.design-system.confirm.confirm-messages
 * @internal
 */
export const confirmMessages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    cancel: { en: "Cancel", ja: "キャンセル" },
    confirm: { en: "OK", ja: "OK" },
  },
});

/** @stability experimental */
export type ConfirmOptions<Msg> = Readonly<{
  open: boolean;
  title: LocalizedText;
  description: LocalizedText;
  confirm: LocalizedText;
  onConfirm: (confirmation: Confirmed) => Msg;
  onCancel: Msg;
}>;

/** @stability experimental */
export const ConfirmDialog = <Msg>(
  html: Html.H<Msg>,
  options: ConfirmOptions<Msg>,
): View.Content<Msg> =>
  AlertDialog(html, {
    props: { open: options.open },
    onEmit: (event) =>
      Option.getOrUndefined(
        Option.liftPredicate(options.onCancel, () => Predicate.isTagged(event, "RequestedClose")),
      ),
    view: (dialog) => {
      const cancel = dialog.close(Button(html, { variant: "outline" }));
      const confirm = Button(html, {
        tone: tones().destructive,
        onPress: options.onConfirm(confirmed),
      }).attrs(agentMarks({ confirm: options.title }));
      return dialogCard(html, dialog, {
        title: options.title,
        description: options.description,
        cancel: dialog.initialFocus(cancel).children(confirmMessages.text("cancel")),
        confirm: confirm.children(options.confirm),
      });
    },
  });
