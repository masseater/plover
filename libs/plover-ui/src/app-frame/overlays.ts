import { ToastProvider } from "@r_masseater/dorvelin";
import { Effect, Schema, Stream } from "effect";
import { Subscription, View } from "effect/ui";
import { Html } from "effect/ui/html";
import { ToastProvider as KitToastProvider, Toaster } from "effect/ui/kit";

import { AskedQuestion } from "#/ask-first/index.ts";
import { plain } from "#/plain/index.ts";

import { frameMessages } from "./frame-messages.ts";
import { toastCards } from "./toast-cards.ts";

/** @hime5 plover.overlays.no-props */
const NoProps = Schema.Struct({});

/** @hime5 plover.overlays.requests */
const requests = Toaster.pipe(
  Effect.map((toaster) => toaster.requests),
  Stream.unwrap,
);

/** @hime5 plover.overlays.relaying */
const RELAYING = [Subscription.make("plover/toasts", requests)];

/** @hime5 plover.overlays.toast-relay */
const ToastRelay = Html.component({
  name: "ToastRelay",
  model: NoProps,
  message: KitToastProvider.receives,
}).make({
  init: () => ({}),
  update: (step, request) => step.send(KitToastProvider, request),
  subscriptions: () => RELAYING,
  view: () => View.text(""),
});

/** @internal */
export const Toasts = plain("Toasts", NoProps, (html) =>
  ToastProvider(html, {
    view: (toast) => {
      const items = toastCards(html, toast, frameMessages.text("close"));
      const region = frameMessages.text("notifications");
      return html.div.children(
        ToastRelay(html, {}),
        toast
          .viewport(html.div)
          .attrs({ "data-slot": "toast-viewport", role: "region", "aria-label": region })
          .children(...items),
      );
    },
  }),
);

/** @internal */
export const Question = plain("Question", NoProps, (html) => AskedQuestion(html));
