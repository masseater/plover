import type { RegisteredTone } from "@r_masseater/plover-model/app-definition";
import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { Option } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { flagged, numberText, shownWhen, styled } from "#/mark-element/index.ts";
import type { Size, HtmlElement, VoidHtmlElement } from "#/mark-element/index.ts";

import type { LinkTarget } from "./href.ts";

/** @hime5 plover.design-system.heading-sizes */
const SIZE_OF = { 1: "xl", 2: "lg", 3: "md", 4: "sm", 5: "xs", 6: "xs" } as const;

/** @stability experimental */
export type HeadingLevel = keyof typeof SIZE_OF;

/** @hime5 plover.plover-ui.src.design-system.text.heading-tag */
type HeadingTag = `h${HeadingLevel}`;

/** @stability experimental */
export type HeadingElement<Msg> =
  | HtmlElement<Msg, "h1">
  | HtmlElement<Msg, "h2">
  | HtmlElement<Msg, "h3">
  | HtmlElement<Msg, "h4">
  | HtmlElement<Msg, "h5">
  | HtmlElement<Msg, "h6">;

/** @internal */
export const headingTagOf = (level: HeadingLevel): HeadingTag => `h${level}`;

/** @internal */
export const headingSizeOf = (level: HeadingLevel): Size => SIZE_OF[level];

const headingTag = <Msg>(html: Html.H<Msg>, tag: HeadingTag): HeadingElement<Msg> => html[tag];

/** @stability experimental */
export const Heading = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{
    level: HeadingLevel;
    size?: Size;
    hidden?: boolean;
    lead?: boolean;
    plain?: boolean;
  }>,
): HeadingElement<Msg> => {
  const tag = headingTagOf(options.level);
  return styled<HeadingElement<Msg>>(headingTag(html, tag), "heading", {
    "data-size": options.size ?? headingSizeOf(options.level),
    "data-lead": flagged(options.lead),
    "data-plain": flagged(options.plain),
    "data-visually-hidden": flagged(options.hidden),
  });
};

/** @internal */
export const newTab = (
  external: boolean | undefined,
): Readonly<{ rel: string | undefined; target: string | undefined }> => ({
  rel: Option.getOrUndefined(shownWhen(external, "noreferrer")),
  target: Option.getOrUndefined(shownWhen(external, "_blank")),
});

/** @stability experimental */
export const Link = <Msg>(
  html: Html.H<Msg>,
  options: LinkTarget & Readonly<{ quiet?: boolean; tone?: RegisteredTone | undefined }>,
): HtmlElement<Msg, "a"> =>
  html.a.attrs({
    "data-link": "",
    href: options.href,
    "data-tone": options.tone,
    "data-link-quiet": Option.getOrUndefined(flagged(options.quiet)),
    ...newTab(options.external),
  });

/**
 * @hime5 plover.design-system.button-variant
 * @stability experimental
 */
export type ButtonVariant = "solid" | "outline" | "ghost";

/**
 * @hime5 plover.design-system.button-size
 * @stability experimental
 */
export type ButtonSize = "sm" | "md" | "lg" | "icon";

/** @stability experimental */
export const ButtonLink = <Msg>(
  html: Html.H<Msg>,
  options: LinkTarget &
    Readonly<{
      variant?: ButtonVariant;
      size?: ButtonSize;
      tone?: RegisteredTone | undefined;
      round?: boolean | undefined;
      wide?: boolean | undefined;
    }>,
): HtmlElement<Msg, "a"> =>
  styled(html.a, "button", {
    href: options.href,
    "data-variant": options.variant,
    "data-size": options.size,
    "data-tone": options.tone,
    "data-round": flagged(options.round),
    "data-wide": flagged(options.wide),
    ...newTab(options.external),
  });

/**
 * @hime5 plover.design-system.image-priority
 * @stability experimental
 */
export type ImagePriority = "high" | "lazy";

const loadingOf = (priority: ImagePriority | undefined): "eager" | "lazy" => {
  if (priority === "high") {
    return "eager";
  }
  return "lazy";
};

/** @stability experimental */
export const Image = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{
    src: string;
    alt: LocalizedText;
    frame?: boolean;
    round?: boolean;
    width?: number;
    height?: number;
    priority?: ImagePriority;
  }>,
): VoidHtmlElement<Msg, "img"> =>
  styled(html.img, "image", {
    src: options.src,
    alt: options.alt,
    decoding: "async",
    fetchpriority: Option.getOrUndefined(shownWhen(options.priority === "high", "high")),
    loading: loadingOf(options.priority),
    "data-frame": flagged(options.frame),
    "data-round": flagged(options.round),
    width: numberText(options.width),
    height: numberText(options.height),
  });

/** @stability experimental */
export const PageHeader = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ title: View.Children<Msg, never>; children?: View.Children<Msg, never> }>,
): HtmlElement<Msg, "header"> =>
  styled(html.header, "page-header").children(
    Heading(html, { level: 1 }).children(options.title),
    options.children ?? [],
  );

/** @stability experimental */
export const EmptyState = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ title: LocalizedText }>,
): HtmlElement<Msg, "div"> =>
  styled(html.div, "empty-state").children(html.p.attr("data-text", "").children(options.title));
