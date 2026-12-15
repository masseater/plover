import type { Html } from "effect/ui/html";

import { defineMessages } from "#/i18n/index.ts";

import type { HtmlElement } from "./element.ts";
import { Page, Text } from "./layout.ts";
import type { HeadingElement } from "./text.ts";
import { Heading } from "./text.ts";

/**
 * @hime5 plover.design-system.fallback-messages
 * @internal
 */
export const fallbackMessages = defineMessages({
  locales: ["ja", "en"],
  defaultLocale: "ja",
  messages: {
    failed: { ja: "ページを表示できませんでした", en: "This page could not be shown" },
    retry: { ja: "時間をおいて開き直してください。", en: "Open it again in a little while." },
    notFound: { ja: "ページが見つかりません", en: "Page not found" },
  },
});

/** @stability experimental */
export const FailedPage = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "main"> =>
  Page(html.main, { width: "sm", gap: "sm" }).children(
    Heading(html, { level: 1, size: "lg" }).children(fallbackMessages.text("failed")),
    Text(html.p).children(fallbackMessages.text("retry")),
  );

/** @stability experimental */
export const NotFoundHeading = <Msg>(html: Html.H<Msg>): HeadingElement<Msg> =>
  Heading(html, { level: 1, size: "lg" }).children(fallbackMessages.text("notFound"));
