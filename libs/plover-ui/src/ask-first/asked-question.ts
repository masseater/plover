import { ConfirmDialog as QuestionDialog } from "@r_masseater/dorvelin";
import type { FrameServices, RegisteredTone } from "@r_masseater/plover-model/app-definition";
import { tones } from "@r_masseater/plover-theme/define-theme";
import { Option, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Button } from "#/draw-parts/index.ts";

import { confirmMessages } from "./confirm.ts";
import { dialogCard } from "./dialog-card.ts";

const toneOf = (destructive: boolean): RegisteredTone | undefined =>
  pipe(
    Option.liftPredicate(tones().destructive, () => destructive),
    Option.getOrUndefined,
  );

/** @internal */
export const AskedQuestion = <Msg>(html: Html.H<Msg>): View.Content<Msg, FrameServices> =>
  QuestionDialog(html, {
    view: ({ question, ...dialog }) => {
      const { title, cancel, confirm, description, destructive = false } = question;
      const cancelling = dialog.cancel(Button(html, { variant: "outline" }));
      const confirming = dialog.confirm(Button(html, { tone: toneOf(destructive) }));
      return dialogCard(html, dialog, {
        title,
        description,
        cancel: cancelling.children(cancel ?? confirmMessages.text("cancel")),
        confirm: confirming.children(confirm ?? confirmMessages.text("confirm")),
      });
    },
  });
