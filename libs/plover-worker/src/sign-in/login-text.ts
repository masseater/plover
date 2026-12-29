import { defineMessages } from "@r_masseater/plover-model/i18n/index.ts";
import type { LocalizedText } from "@r_masseater/plover-model/i18n/index.ts";
import { Schema, Struct } from "effect";

/**
 * @hime5 plover.login-text.login-messages
 * @internal
 */
export const loginMessages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    email: { en: "Email address", ja: "メールアドレス" },
    send: { en: "Email me a sign-in link", ja: "ログイン用のリンクをメールで受け取る" },
    sent: {
      en: "Check your inbox for the sign-in link.",
      ja: "届いたメールのリンクを開いてください。",
    },
    failed: {
      en: "That did not work. Try again.",
      ja: "うまくいきませんでした。もう一度試してください。",
    },
    passkey: { en: "Sign in with a passkey", ja: "パスキーでログイン" },
    passkeyDone: { en: "Signed in.", ja: "ログインしました。" },
    addPasskey: { en: "Add a passkey for this device", ja: "この端末のパスキーを登録" },
    addPasskeyDone: { en: "The passkey was added.", ja: "パスキーを登録しました。" },
    signOut: { en: "Sign out", ja: "ログアウト" },
    signOutDone: { en: "Signed out.", ja: "ログアウトしました。" },
  },
});

/**
 * @hime5 plover.login-text.button-text
 * @internal
 */
export interface ButtonText {
  readonly label: LocalizedText;
  readonly done: LocalizedText;
}

const { text } = loginMessages;

/** @hime5 plover.login-text.button-texts */
const BUTTON_TEXTS = {
  passkey: (): ButtonText => ({ label: text("passkey"), done: text("passkeyDone") }),
  "add-passkey": (): ButtonText => ({ label: text("addPasskey"), done: text("addPasskeyDone") }),
  "sign-out": (): ButtonText => ({ label: text("signOut"), done: text("signOutDone") }),
};

/**
 * @hime5 plover.login-text.button-action
 * @stability experimental
 */
export const ButtonAction = Schema.Literals(Struct.keys(BUTTON_TEXTS));

/** @stability experimental */
export const buttonActionSchema = (): typeof ButtonAction => ButtonAction;

/** @internal */
export const buttonTextOf = (action: typeof ButtonAction.Type): ButtonText =>
  BUTTON_TEXTS[action]();
