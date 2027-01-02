import { Function, Result, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  AlertDialog as KitAlertDialog,
  Dialog as KitDialog,
  DialogEvents as KitDialogEvents,
  DialogProps as KitDialogProps,
} from "effect/ui/kit";

import { NO_TRIGGER, openFace, popupDoor } from "#/describe-choices/index.ts";
import { describeAs, describePart, sets } from "#/describe-part/index.ts";
import type { PartDescriptor } from "#/describe-part/index.ts";
import { flags, spoken } from "#/flag.ts";
import { SheetBelow, SheetFields } from "#/sheet/index.ts";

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
});

const Headless = Html.component({
  name: "DorvelinDialog",
  props: DialogProps,
  model: Schema.Null,
  message: DialogMessage,
  events: KitDialogEvents,
  restore: false,
}).make({
  init: Function.constNull,
  update: {
    Asked: (step, { event }) => {
      if (step.props.pending === true && KitDialogEvents.guards.RequestedClose(event)) {
        return step.model;
      }
      return step.emit(event);
    },
  },
  parts: (part) => {
    const { pending, sheet, ...props } = part.props;
    return part.child(KitDialog, {
      props,
      onEmit: (event) => DialogMessage.Asked({ event }),
      parts: (dialog) => ({
        ...dialog,
        pending: pending === true,
        popup: part.part(dialog.popup, (element) =>
          element.onMount(SheetBelow({ sheet })).attrs(spoken({ "aria-busy": pending })),
        ),
        close: part.part(dialog.close, (element) =>
          element.attrs({
            ...spoken({ "aria-disabled": pending }),
            ...flags({ "data-pending": pending }),
          }),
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
    set: sets(
      "Open or close it.",
      Schema.Boolean,
      (
        { triggerId = NO_TRIGGER, pending = false },
        shown,
      ): Result.Result<KitDialogEvents, string> => {
        if (shown) {
          return Result.succeed(KitDialogEvents.RequestedOpen({ triggerId }));
        }
        if (pending) {
          return Result.fail("it cannot close while it is working");
        }
        return Result.succeed(KitDialogEvents.RequestedClose({ reason: "close-press" }));
      },
    ),
  },
  doors: popupDoor,
};

/** @stability experimental */
export const Dialog = describePart(Headless, { ...DIALOG, kind: "dialog" });

/** @stability experimental */
export const AlertDialog = describeAs(KitAlertDialog, { ...DIALOG, kind: "alert-dialog" });
