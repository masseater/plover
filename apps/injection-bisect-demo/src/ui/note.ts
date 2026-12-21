import type { LocalizedText } from "@masseater.dev/plover";
import { Cluster, Icon, Text } from "@masseater.dev/plover/ui";
import type { HtmlElement } from "@masseater.dev/plover/ui";
import type { Html } from "effect/ui/html";
import type { IconNode } from "lucide";

/** @stability experimental */
export const Note = <Msg>({
  html,
  icon,
  text,
}: Readonly<{ html: Html.H<Msg>; icon: IconNode; text: LocalizedText | string }>): HtmlElement<
  Msg,
  "p"
> =>
  Text(Cluster(html.p, { gap: "xs", align: "start", nowrap: true }), {
    size: "xs",
    quiet: true,
  }).children(Icon(html, { node: icon, size: "sm" }), html.span.children(text));
