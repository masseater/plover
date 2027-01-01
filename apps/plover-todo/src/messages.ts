import { defineMessages } from "@r_masseater/plover";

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
    slow: { en: "Slow", ja: "遅いページ" },
    slowDescription: {
      en: "A page that waits a second for its number.",
      ja: "数が届くまで 1 秒かかるページ。",
    },
    ticks: { en: "Ticks", ja: "刻み" },
    ticksDescription: {
      en: "A stream that dies after its first numbers.",
      ja: "最初の数個を出したあとに止まるストリーム。",
    },
    orders: { en: "Orders", ja: "注文" },
    ordersDescription: {
      en: "A list that sorts, filters and loads more.",
      ja: "並べ替え、絞り込み、続きの読み込みができる一覧。",
    },
    noOrders: { en: "No order matches.", ja: "当てはまる注文はありません。" },
    item: { en: "Item", ja: "品物" },
    state: { en: "State", ja: "状態" },
    total: { en: "Total", ja: "合計" },
    waiting: { en: "Waiting", ja: "発送待ち" },
    shipped: { en: "Shipped", ja: "発送済み" },
    least: { en: "Total of at least", ja: "合計の下限" },
    parts: { en: "Parts", ja: "部品" },
    partsDescription: {
      en: "Every part that plover adds to the kit.",
      ja: "plover が kit に足した部品のすべて。",
    },
    stage: { en: "Stage", ja: "舞台" },
    stageDescription: {
      en: "Acts that plover bakes into CSS at build time.",
      ja: "plover がビルド時に CSS へ変換する演出。",
    },
    story: { en: "Story", ja: "物語" },
    storyDescription: {
      en: "Chapters, cues and acts that follow the scroll.",
      ja: "スクロールに合わせて切り替わる章と合図と演出。",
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
    todos: { en: "Todos", ja: "やること" },
    noTodos: { en: "No todos yet", ja: "やることはまだありません" },
    refresh: { en: "Refresh", ja: "更新" },
    bump: { en: "Bump", ja: "増やす" },
    add: { en: "Add", ja: "追加" },
    title: { en: "Title", ja: "タイトル" },
    added: { en: "Todo added", ja: "やることを追加しました" },
    removed: { en: "Todo removed", ja: "やることを消しました" },
    addTodo: { en: "Add todo", ja: "やることを追加" },
    remove: { en: "Remove", ja: "削除" },
    removeTitle: { en: "Remove this todo?", ja: "このやることを削除しますか？" },
    removeDescription: {
      en: "The todo is removed for everyone.",
      ja: "このやることは全員の一覧から消えます。",
    },
    clear: { en: "Clear all", ja: "すべて消す" },
    cleared: { en: "All todos cleared", ja: "やることをすべて消しました" },
    throw: { en: "Throw", ja: "例外を投げる" },
    throwWithId: { en: "Throw with id", ja: "ID 付きで例外を投げる" },
    die: { en: "Die", ja: "異常終了する" },
    explode: { en: "Explode", ja: "破裂させる" },
    collapse: { en: "Collapse", ja: "崩す" },
    ping: { en: "Ping", ja: "疎通を確かめる" },
  },
});
