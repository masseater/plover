import type { Html } from "@effect/ui/html";
import { Icon } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import type { IconNode } from "lucide";

/** @stability experimental */
export const Note = <Msg>({
  html,
  icon,
  text,
}: Readonly<{ html: Html.H<Msg>; icon: IconNode; text: string }>): HtmlElement<Msg, "p"> =>
  html.p
    .class(
      "text-muted-foreground flex items-start gap-2 text-xs [&_svg]:mt-0.5 [&_svg]:size-3.5 [&_svg]:shrink-0",
    )
    .children(Icon({ html, node: icon }), text);
