import { confirmed } from "@r_masseater/plover-model/confirmation.ts";
import type { Confirmed } from "@r_masseater/plover-model/confirmation.ts";
import { defineMessages } from "@r_masseater/plover-model/i18n/index.ts";
import type { LocalizedText } from "@r_masseater/plover-model/i18n/index.ts";
import { tones } from "@r_masseater/plover-theme/index.ts";
import { Option, Predicate } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { AlertDialog, Button } from "./kit.ts";
import { Cluster, Stack, Text } from "./layout.ts";
import { Heading } from "./text.ts";

/**
 * @hime5 plover.design-system.confirm.confirm-messages
 * @internal
 */
export const confirmMessages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    cancel: { en: "Cancel", ja: "キャンセル" },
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
      });
      const actions = Cluster(html.div, { gap: "sm", justify: "end" }).children(
        dialog.initialFocus(cancel).children(confirmMessages.text("cancel")),
        confirm.children(options.confirm),
      );
      const title = dialog.title(Heading(html, { level: 2, size: "md" }));
      const description = dialog.description(Text(html.p));
      const popup = dialog
        .popup(Stack(html.div, { gap: "md" }))
        .children(
          title.children(options.title),
          description.children(options.description),
          actions,
        );
      const portal = Option.fromNullishOr(dialog.portal(html.div));
      return html.div.children(
        portal.pipe(
          Option.map((shown) => shown.children(popup)),
          Option.getOrUndefined,
        ),
      );
    },
  });
