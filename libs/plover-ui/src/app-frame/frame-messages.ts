import { defineMessages } from "@r_masseater/plover-model/i18n";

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
      en: "You are offline. Changes cannot be sent until the connection returns.",
      ja: "オフラインです。接続が戻るまで変更は送れません。",
    },
  },
});
