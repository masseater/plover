import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  AlertDialog as KitAlertDialog,
  Dialog as KitDialog,
  DialogEvents as KitDialogEvents,
  DialogProps as KitDialogProps,
} from "effect/ui/kit";

import { NO_TRIGGER, openFace, opens, popupDoor } from "#/describe-choices/index.ts";
import { describeAs, describePart } from "#/describe-part/index.ts";
import type { PartDescriptor } from "#/describe-part/index.ts";
import { flag, said } from "#/flag.ts";
import { SheetFields, asSheet, sheetChanges } from "#/listbox-extras/index.ts";

/**
 * @hime5 dorvelin.dialog.props
 * @stability experimental
 */
export const DialogProps = Schema.Struct({
  ...KitDialogProps.fields,
  ...SheetFields,
  pending: Schema.optional(Schema.Boolean),
});

type Props = typeof DialogProps.Type;

/** @hime5 dorvelin.dialog.message */
const DialogMessage = UiSchema.TaggedEnum({
  Asked: { event: KitDialogEvents },
  MatchedSheet: { matches: Schema.Boolean },
});

/** @hime5 dorvelin.dialog.headless */
const Headless = Html.component({
  name: "DorvelinDialog",
  props: DialogProps,
  model: Schema.Struct({ sheet: Schema.Boolean }),
  message: DialogMessage,
  events: KitDialogEvents,
  restore: false,
}).make({
  init: () => ({ sheet: false }),
  update: {
    Asked: (step, { event }) => {
      if (step.props.pending === true && KitDialogEvents.guards.RequestedClose(event)) {
        return step.model;
      }
      return step.emit(event);
    },
    MatchedSheet: (step, { matches }) => step.evolve({ sheet: matches }),
  },
  subscriptions: ({ props }) =>
    sheetChanges(props.sheet, (matches) => DialogMessage.MatchedSheet({ matches })),
  parts: (part, { sheet }) => {
    const { pending, sheet: _query, ...props } = part.props;
    return part.child(KitDialog, {
      props,
      onEmit: (event) => DialogMessage.Asked({ event }),
      parts: (dialog) => ({
        ...dialog,
        sheet,
        pending: pending === true,
        popup: part.part(dialog.popup, (element) =>
          asSheet(element, sheet).attr("aria-busy", said(pending)),
        ),
        close: part.part(dialog.close, (element) =>
          element.attrs({ "aria-disabled": said(pending), "data-pending": flag(pending) }),
        ),
      }),
    });
  },
});

/** @hime5 dorvelin.dialog.actions */
const DIALOG: Pick<
  PartDescriptor<Props, KitDialogEvents>,
  "anchors" | "face" | "actions" | "doors"
> = {
  anchors: ["trigger", "popup"],
  face: (props) => ({ ...openFace(props), busy: props.pending }),
  actions: {
    set: opens(
      ({ triggerId = NO_TRIGGER }) => KitDialogEvents.RequestedOpen({ triggerId }),
      () => KitDialogEvents.RequestedClose({ reason: "close-press" }),
    ),
  },
  doors: popupDoor,
};

/** @stability experimental */
export const Dialog = describePart(Headless, { ...DIALOG, kind: "dialog" });

/** @stability experimental */
export const AlertDialog = describeAs(KitAlertDialog, { ...DIALOG, kind: "alert-dialog" });
