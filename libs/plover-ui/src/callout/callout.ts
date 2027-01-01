import { defineMessages } from "@r_masseater/plover-model/i18n";
import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { Option, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { CircleCheck, Info, OctagonAlert, TriangleAlert } from "lucide";

import { Icon } from "#/draw-icon/index.ts";
import { styled } from "#/mark-element/index.ts";
import type { HtmlElement } from "#/mark-element/index.ts";

/**
 * @hime5 plover.design-system.callout-messages
 * @internal
 */
export const calloutMessages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    note: { en: "Note", ja: "補足" },
    success: { en: "Done", ja: "完了" },
    warning: { en: "Caution", ja: "注意" },
    danger: { en: "Warning", ja: "警告" },
  },
});

/** @hime5 plover.design-system.callout-looks */
const LOOKS = {
  note: { tone: "primary", node: Info },
  success: { tone: "success", node: CircleCheck },
  warning: { tone: "warning", node: TriangleAlert },
  danger: { tone: "destructive", node: OctagonAlert },
} as const;

/** @stability experimental */
export const Callout = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{
    kind: keyof typeof LOOKS;
    title?: LocalizedText;
    children: View.Content<Msg> | View.Children<Msg, never>;
  }>,
): HtmlElement<Msg, "div"> => {
  const { kind, title, children } = options;
  const { tone, node } = LOOKS[kind];
  const named = calloutMessages.text(kind);
  const heading = pipe(
    Option.fromUndefinedOr(title),
    Option.match({
      onNone: () => [named],
      onSome: (shown) => [html.span.attr("data-visually-hidden", "").children(named), shown],
    }),
  );
  return styled(html.div, "callout", { role: "note" }).children(
    styled(html.p, "callout-title").children(
      Icon(html, { node }).attr("data-tone", tone),
      ...heading,
    ),
    styled(html.div, "callout-body").children(children),
  );
};
