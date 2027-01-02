import type { verbatim } from "@r_masseater/plover";
import { Cluster, Icon, Text } from "@r_masseater/plover/ui";
import type { Html } from "effect/ui/html";
import type { IconNode } from "lucide";

type LocalizedText = ReturnType<typeof verbatim>;

/** @stability experimental */
export const Note = <Msg>({
  html,
  icon,
  text,
}: Readonly<{ html: Html.H<Msg>; icon: IconNode; text: LocalizedText | string }>): ReturnType<
  Html.H<Msg>["p"]["attr"]
> =>
  Text(Cluster(html.p, { gap: "xs", align: "start", nowrap: true }), {
    size: "xs",
    quiet: true,
  }).children(Icon(html, { node: icon, size: "sm" }), html.span.children(text));
