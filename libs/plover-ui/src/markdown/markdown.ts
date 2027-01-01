import { defineMessages, verbatim } from "@r_masseater/plover-model/i18n";
import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { Option, Predicate, Schema } from "effect";
import type { View } from "effect/ui";
import { Markdown as EffectMarkdown, MarkdownParser } from "effect/ui/html";
import type { Html } from "effect/ui/html";

import { Prose } from "#/layout/index.ts";
import { shownWhen, trait } from "#/mark-element/index.ts";
import { plain } from "#/plain/index.ts";
import { Table } from "#/table/index.ts";
import { Image, newTab } from "#/text/index.ts";

/**
 * @hime5 plover.markdown.messages
 * @internal
 */
export const markdownMessages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    table: { en: "Table", ja: "表" },
    code: { en: "Code", ja: "コード" },
    done: { en: "Done", ja: "完了" },
    open: { en: "Not done", ja: "未完了" },
  },
});

/** @hime5 plover.markdown.site */
const SITE = "https://site.invalid";

/** @hime5 plover.markdown.web-protocols */
const WEB_PROTOCOLS: ReadonlySet<string> = new Set(["http:", "https:"]);

/** @hime5 plover.markdown.written-by-a-user */
const WRITTEN_BY_A_USER = "ugc nofollow noreferrer";

/** @hime5 plover.markdown.levels-under */
const LEVELS_UNDER = {
  2: { 1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 6 },
  3: { 1: 3, 2: 4, 3: 5, 4: 6, 5: 6, 6: 6 },
  4: { 1: 4, 2: 5, 3: 6, 4: 6, 5: 6, 6: 6 },
} as const;

/** @hime5 plover.markdown.focusable */
const FOCUSABLE = "0";

/** @hime5 plover.markdown.top-level */
const TOP_LEVEL = 2;

type TopLevel = keyof typeof LEVELS_UNDER;

const isTopLevel = (value: unknown): value is TopLevel =>
  Predicate.isNumber(value) && Predicate.hasProperty(LEVELS_UNDER, value);

const addressOf = (url: string): Option.Option<URL> =>
  Option.liftThrowable(() => new URL(url, SITE))();

const staysOnSite = (url: string): boolean =>
  Option.exists(addressOf(url), ({ origin }) => origin === SITE);

const opensElsewhere = (url: string): boolean =>
  !staysOnSite(url) && Option.exists(addressOf(url), ({ protocol }) => WEB_PROTOCOLS.has(protocol));

const taskText = (isDone: boolean): LocalizedText => {
  if (isDone) {
    return markdownMessages.text("done");
  }
  return markdownMessages.text("open");
};

/** @hime5 plover.markdown.views */
const VIEWS: Partial<EffectMarkdown.Views<never>> = {
  Text: (_html, { value }) => verbatim(value),
  Link: (html, { url, title }, content) =>
    trait(html.a, {
      href: url,
      title: Option.getOrUndefined(title),
      ...newTab(opensElsewhere(url)),
      rel: shownWhen(!staysOnSite(url), WRITTEN_BY_A_USER),
    }).children(content),
  Image: (html, { url, alt }) => {
    if (staysOnSite(url)) {
      return Image(html, { src: url, alt: verbatim(alt), priority: "lazy" });
    }
    return html.span.children(verbatim(alt));
  },
  CodeBlock: (html, { value }) =>
    trait(html.pre, {
      role: "group",
      "aria-label": markdownMessages.text("code"),
      tabindex: FOCUSABLE,
      translate: "no",
    }).children(html.code.children(value)),
  ListItem: (html, { checked }, blocks) =>
    Option.match(checked, {
      onNone: () => html.li.children(blocks),
      onSome: (isDone) =>
        html.li.attr("data-task", "").children(
          html.input
            .attrs({ type: "checkbox", "aria-label": taskText(isDone) })
            .disabled(true)
            .checked(isDone),
          ...blocks,
        ),
    }),
  Table: (html, ...[, headerRow, bodyRows]) =>
    Table(html, {
      label: markdownMessages.text("table"),
      children: [html.thead.children(headerRow), html.tbody.children(bodyRows)],
    }),
};

/** @hime5 plover.markdown.written-text */
const WrittenText = plain(
  "PloverMarkdown",
  Schema.Struct({ source: Schema.String, level: Schema.declare(isTopLevel) }),
  (html, { source, level }) => {
    const { document } = MarkdownParser.parseMarkdownLenient(source, { islands: {} });
    return Prose(html.div).children(
      EffectMarkdown.viewBlocks(html, document, {
        views: {
          ...VIEWS,
          Heading: (_html, heading, content) =>
            html[`h${LEVELS_UNDER[level][heading.level]}`].children(content),
        },
      }),
    );
  },
);

/** @stability experimental */
export const Markdown = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ source: string; level?: TopLevel; key?: string }>,
): View.Content<Msg> =>
  WrittenText(html, {
    key: options.key,
    props: { source: options.source, level: options.level ?? TOP_LEVEL },
  });
