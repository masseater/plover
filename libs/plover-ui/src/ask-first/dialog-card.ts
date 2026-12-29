import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { Array as Arr, Option, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Cluster, Text } from "#/layout/index.ts";
import { styled } from "#/mark-element/index.ts";
import type { HtmlElement } from "#/mark-element/index.ts";
import { Heading } from "#/text/index.ts";
import type { HeadingElement } from "#/text/index.ts";

type Drawn<Msg, Tag extends Html.ContainerTag> = (
  element: HtmlElement<Msg, Tag>,
) => HtmlElement<Msg, Tag>;

type Portal<Msg> = (element: HtmlElement<Msg, "div">) => HtmlElement<Msg, "div"> | undefined;

interface DialogParts<Msg> {
  readonly portal: Portal<Msg>;
  readonly backdrop: Portal<Msg>;
  readonly viewport: Drawn<Msg, "div">;
  readonly popup: Drawn<Msg, "div">;
  readonly title: (element: HeadingElement<Msg>) => HeadingElement<Msg>;
  readonly description: Drawn<Msg, "p">;
}

type DialogWords<Msg> = Readonly<{
  title: string;
  description: LocalizedText | string | undefined;
  cancel: HtmlElement<Msg, "button">;
  confirm: HtmlElement<Msg, "button">;
}>;

const asButton = <Msg>(button: HtmlElement<Msg, "button">): HtmlElement<Msg, "button"> =>
  button.attrs({ "data-slot": "button" });

/** @internal */
export const dialogCard = <Msg>(
  html: Html.H<Msg>,
  parts: DialogParts<Msg>,
  { title, description, cancel, confirm }: DialogWords<Msg>,
): View.Content<Msg> => {
  const heading = parts.title(Heading(html, { level: 2, size: "md" })).children(title);
  const words = pipe(
    Option.fromUndefinedOr(description),
    Option.map((text) => parts.description(Text(html.p)).children(text)),
  );
  const actions = Cluster(html.div, { gap: "sm", justify: "end" }).children(
    asButton(cancel),
    asButton(confirm),
  );
  const popup = parts
    .popup(html.div)
    .attrs({ "data-slot": "alert-dialog-popup" })
    .children(heading, ...Arr.fromOption(words), actions);
  const layers = html.div.children(
    parts.backdrop(styled(html.div, "alert-dialog-backdrop")),
    parts.viewport(styled(html.div, "alert-dialog-viewport")).children(popup),
  );
  return html.div.children(parts.portal(layers));
};
