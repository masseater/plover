import type { ButtonAction, LoginLanguage } from "./login-message.ts";

/**
 * @hime5 plover.login-text.login-text
 * @internal
 */
export interface LoginText {
  readonly email: string;
  readonly send: string;
  readonly sent: string;
  readonly failed: string;
  readonly buttons: Readonly<
    Record<typeof ButtonAction.Type, Readonly<{ label: string; done: string }>>
  >;
}

/** @hime5 plover.login-text.texts */
const TEXTS: Readonly<Record<typeof LoginLanguage.Type, LoginText>> = {
  en: {
    email: "Email address",
    send: "Email me a sign-in link",
    sent: "Check your inbox for the sign-in link.",
    failed: "That did not work. Try again.",
    buttons: {
      passkey: { label: "Sign in with a passkey", done: "Signed in." },
      "add-passkey": { label: "Add a passkey for this device", done: "The passkey was added." },
      "sign-out": { label: "Sign out", done: "Signed out." },
    },
  },
  ja: {
    email: "メールアドレス",
    send: "ログイン用のリンクをメールで受け取る",
    sent: "届いたメールのリンクを開いてください。",
    failed: "うまくいきませんでした。もう一度試してください。",
    buttons: {
      passkey: { label: "パスキーでログイン", done: "ログインしました。" },
      "add-passkey": { label: "この端末のパスキーを登録", done: "パスキーを登録しました。" },
      "sign-out": { label: "ログアウト", done: "ログアウトしました。" },
    },
  },
};

/** @internal */
export const textOf = (lang: typeof LoginLanguage.Type): LoginText => TEXTS[lang];
