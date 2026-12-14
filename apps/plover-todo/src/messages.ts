import { defineMessages, msg } from "@masseater.dev/plover";

/**
 * @hime5 plover-todo.messages.messages
 * @stability experimental
 */
export const messages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    homeDescription: {
      en: "Todos kept by the plover sample app.",
      ja: "plover のサンプルアプリが記録するやること。",
    },
    about: { en: "About", ja: "このアプリについて" },
    aboutDescription: {
      en: "What the plover sample app proves.",
      ja: "plover のサンプルアプリが確かめること。",
    },
    aboutHeading: {
      en: "plover-todo prerendered at build time",
      ja: "ビルド時に事前描画した plover-todo",
    },
    broken: { en: "Broken", ja: "壊れたページ" },
    brokenDescription: {
      en: "A page whose view fails on purpose.",
      ja: "わざと描画に失敗するページ。",
    },
    failures: { en: "Failures", ja: "失敗" },
    failuresDescription: {
      en: "Buttons that fail in each way plover reports.",
      ja: "plover が報告する失敗をひとつずつ起こすボタン。",
    },
    ticks: { en: "Ticks", ja: "刻み" },
    ticksDescription: {
      en: "A stream that dies after its first numbers.",
      ja: "最初の数個を出したあとに止まるストリーム。",
    },
    signIn: { en: "Sign in", ja: "ログイン" },
    signInDescription: {
      en: "Sign in to the plover sample app.",
      ja: "plover のサンプルアプリにログインする。",
    },
    account: { en: "Account", ja: "アカウント" },
    accountDescription: {
      en: "Passkeys of the signed-in person.",
      ja: "ログインしている人のパスキー。",
    },
    notFound: { en: "Not found", ja: "見つかりません" },
    notFoundDescription: {
      en: "No page lives at this address.",
      ja: "このアドレスにはページがありません。",
    },
    failed: { en: "Something broke", ja: "問題が起きました" },
    todos: { en: "Todos", ja: "やること" },
    loading: { en: "Loading", ja: "読み込み中" },
    loadFailed: { en: "failed", ja: "失敗しました" },
    noTodos: { en: "No todos yet", ja: "やることはまだありません" },
    refresh: { en: "Refresh", ja: "更新" },
    bump: { en: "Bump", ja: "増やす" },
    add: { en: "Add", ja: "追加" },
    throw: { en: "Throw", ja: "例外を投げる" },
    throwWithId: { en: "Throw with id", ja: "ID 付きで例外を投げる" },
    die: { en: "Die", ja: "異常終了する" },
    explode: { en: "Explode", ja: "破裂させる" },
    collapse: { en: "Collapse", ja: "崩す" },
    ping: { en: "Ping", ja: "疎通を確かめる" },
    todoCount: {
      en: msg.plural("count", { one: "{$count} todo", other: "{$count} todos" }),
      ja: msg.plural("count", { other: "やること {$count} 件" }),
    },
  },
});
