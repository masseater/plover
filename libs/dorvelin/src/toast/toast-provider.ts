import { Schema } from "effect";
import { ToastProvider as KitToastProvider } from "effect/ui/kit";

import { clicked, shownIn } from "#/describe-choices/index.ts";
import { describePart, performs } from "#/describe-part/index.ts";

/** @hime5 dorvelin.toast.toast-close */
const TOAST_CLOSE = "close";

/** @stability experimental */
export const ToastProvider = describePart(KitToastProvider, {
  kind: "toasts",
  anchors: ["viewport"],
  items: ["root", TOAST_CLOSE, "action"],
  face: (_props, element) => ({ options: shownIn(element, "root") }),
  actions: {
    dismiss: performs("Dismiss one toast.", Schema.String, (element, value) =>
      clicked(element, TOAST_CLOSE, value),
    ),
    press: performs("Press the button of one toast.", Schema.String, (element, value) =>
      clicked(element, "action", value),
    ),
  },
});
