import { defineMessages } from "@r_masseater/plover-model/i18n";

/**
 * @hime5 plover.query-list.messages
 * @internal
 */
export const listMessages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    filter: { en: "Filter", ja: "絞り込む" },
    any: { en: "Any", ja: "すべて" },
    clear: { en: "Clear the filters", ja: "絞り込みを解除" },
    columns: { en: "Columns", ja: "表示する列" },
    shown: { en: "{$count} shown", ja: "{$count} 件を表示" },
    all: { en: "All {$count} shown", ja: "全 {$count} 件を表示" },
    more: { en: "Show more", ja: "さらに表示" },
    loading: { en: "Loading more", ja: "続きを読み込み中" },
    failed: { en: "The rest could not be loaded.", ja: "続きを読み込めませんでした。" },
    again: { en: "Try again", ja: "もう一度読み込む" },
  },
});
