import { ToastProvider, confirmerLayer } from "@r_masseater/dorvelin";
import { defineMessages } from "@r_masseater/plover-model/i18n/index.ts";
import type { Direction } from "@r_masseater/plover-model/i18n/index.ts";
import type { FrameServices } from "@r_masseater/plover-model/model/index.ts";
import { Array as Arr, Layer } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { DirectionProvider, Toaster, ToasterRelay } from "effect/ui/kit";

import { AskedQuestion } from "./asked-question.ts";
import { toastCards } from "./toast-cards.ts";

/**
 * @hime5 plover.app-frame.frame-messages
 * @internal
 */
export const frameMessages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    close: { en: "Close", ja: "閉じる" },
    notifications: { en: "Notifications", ja: "通知" },
    skip: { en: "Skip to main content", ja: "本文へ移動" },
    offline: {
      en: "You are offline. Changes wait until the connection returns.",
      ja: "オフラインです。接続が戻るまで変更は送られません。",
    },
  },
});

const frameNotices = <Msg>(html: Html.H<Msg>, online: boolean): readonly View.Content<Msg>[] => [
  html.a.attrs({ "data-slot": "skip-link", href: "#main" }).children(frameMessages.text("skip")),
  ...Arr.filter(
    [
      html.p
        .attrs({ "data-slot": "offline-notice", role: "status" })
        .children(frameMessages.text("offline")),
    ],
    () => !online,
  ),
];

/**
 * @hime5 plover.app-frame.frame-services
 * @internal
 */
export const frameServices: Layer.Layer<FrameServices> = Layer.mergeAll(
  Toaster.layer,
  confirmerLayer,
);

/** @internal */
export const AppFrame = <Msg, Requirements>(
  html: Html.H<Msg>,
  options: Readonly<{
    direction: Direction;
    online: boolean;
    content: View.Content<Msg, Requirements>;
  }>,
): View.Content<Msg, Requirements | FrameServices> => {
  const { direction, online, content } = options;
  return DirectionProvider(html, {
    props: { direction },
    view: () =>
      ToastProvider(html, {
        view: (toast) => {
          const items = toastCards(html, toast, frameMessages.text("close"));
          const region = frameMessages.text("notifications");
          return html.div.attrs({ "data-slot": "app-frame", dir: direction }).children(
            ...frameNotices(html, online),
            content,
            ToasterRelay(html, {}),
            AskedQuestion(html),
            toast
              .viewport(html.div)
              .attrs({ "data-slot": "toast-viewport", role: "region", "aria-label": region })
              .children(...items),
          );
        },
      }),
  });
};
