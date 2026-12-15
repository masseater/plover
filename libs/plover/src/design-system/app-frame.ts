import { Array as Arr, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { DirectionProvider, ToastProvider, ToasterRelay } from "effect/ui/kit";
import type { Toaster } from "effect/ui/kit";

import { defineMessages } from "#/i18n/index.ts";
import type { Direction } from "#/i18n/index.ts";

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
  },
});

/** @internal */
export const AppFrame = <Msg, Requirements>(
  html: Html.H<Msg>,
  options: Readonly<{ direction: Direction; content: View.Content<Msg, Requirements> }>,
): View.Content<Msg, Requirements | Toaster> => {
  const { direction, content } = options;
  return DirectionProvider(html, {
    props: { direction },
    view: () =>
      ToastProvider(html, {
        view: (toast) => {
          const items = pipe(
            toast.toasts,
            Arr.map((item) => {
              const close = frameMessages.text("close");
              return toast
                .root({ element: html.div.key(item.id), toast: item })
                .attrs({ "data-slot": "toast" })
                .children(
                  toast
                    .title({ element: html.p, toast: item })
                    .attrs({ "data-slot": "toast-title" }),
                  toast
                    .description({ element: html.p, toast: item })
                    .attrs({ "data-slot": "toast-description" }),
                  toast
                    .close({ element: html.button, toast: item })
                    .attrs({ "data-slot": "toast-close" })
                    .children(close),
                );
            }),
          );
          const region = frameMessages.text("notifications");
          return html.div.attrs({ "data-slot": "app-frame", dir: direction }).children(
            content,
            ToasterRelay(html, {}),
            toast
              .viewport(html.div)
              .attrs({ "data-slot": "toast-viewport", role: "region", "aria-label": region })
              .children(...items),
          );
        },
      }),
  });
};
