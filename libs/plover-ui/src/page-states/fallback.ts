import { defineMessages } from "@r_masseater/plover-model/i18n";
import { Option } from "effect";
import type { Html } from "effect/ui/html";

import { Main, Skeleton, Text } from "#/layout/index.ts";
import { styled } from "#/mark-element/index.ts";
import type { HtmlElement } from "#/mark-element/index.ts";
import type { HeadingElement } from "#/text/index.ts";
import { Heading } from "#/text/index.ts";

/**
 * @hime5 plover.design-system.fallback-messages
 * @internal
 */
export const fallbackMessages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    failed: { ja: "ページを表示できませんでした", en: "This page could not be shown" },
    retry: { ja: "時間をおいて開き直してください。", en: "Open it again in a little while." },
    notFound: { ja: "ページが見つかりません", en: "Page not found" },
    loading: { ja: "読み込み中", en: "Loading" },
    loadFailed: { ja: "読み込めませんでした", en: "This could not be loaded" },
    reload: { ja: "読み込み直す", en: "Load again" },
    traceId: { ja: "問い合わせ番号", en: "Reference" },
  },
});

const traceLine = <Msg>(
  html: Html.H<Msg>,
  traceId: Option.Option<string>,
): readonly HtmlElement<Msg, "p">[] =>
  Option.match(traceId, {
    onNone: () => [],
    onSome: (shown) => [
      html.p
        .attr("data-slot", "failed-trace")
        .children(
          fallbackMessages.text("traceId"),
          html.code.attr("translate", "no").children(shown),
        ),
    ],
  });

/** @stability experimental */
export const FailedPage = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ traceId: Option.Option<string> }>,
): HtmlElement<Msg, "main"> =>
  Main(html, { width: "sm", gap: "sm" }).children(
    Heading(html, { level: 1, size: "lg" }).children(fallbackMessages.text("failed")),
    Text(html.p).children(fallbackMessages.text("retry")),
    ...traceLine(html, options.traceId),
  );

/** @stability experimental */
export const NotFoundHeading = <Msg>(html: Html.H<Msg>): HeadingElement<Msg> =>
  Heading(html, { level: 1, size: "lg" }).children(fallbackMessages.text("notFound"));

/** @stability experimental */
export const LoadingState = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "div"> =>
  Skeleton(html.div, { lines: 3 }).attrs({
    role: "status",
    "aria-label": fallbackMessages.text("loading"),
  });

/** @stability experimental */
export const FailedState = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ traceId: Option.Option<string> }>,
): HtmlElement<Msg, "div"> =>
  styled(html.div, "failed-state", { role: "alert" }).children(
    html.p
      .attrs({ "data-text": "", "data-text-bold": "" })
      .children(fallbackMessages.text("loadFailed")),
    ...traceLine(html, options.traceId),
    html.a
      .attrs({ href: "", rel: "external", "data-slot": "failed-reload" })
      .children(fallbackMessages.text("reload")),
  );
