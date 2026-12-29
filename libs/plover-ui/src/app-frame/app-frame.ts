import type { FrameServices } from "@r_masseater/plover-model/app-definition";
import type { Direction } from "@r_masseater/plover-model/i18n";
import { Array as Arr } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { DirectionProvider } from "effect/ui/kit";

import { frameMessages } from "./frame-messages.ts";
import { LateQuestion, LateToasts } from "./late-overlays.ts";

const frameNotices = <Msg>(html: Html.H<Msg>, online: boolean): readonly View.Content<Msg>[] => [
  html.a.attrs({ "data-slot": "skip-link", href: "#main" }).children(frameMessages.text("skip")),
  ...Arr.filter(
    [
      html.p
        .attrs({ "data-slot": "offline-notice", role: "status" })
        .children(frameMessages.text("offline")),
    ],
    () => !online,
  ),
];

/** @internal */
export const AppFrame = <Msg, Requirements>(
  html: Html.H<Msg>,
  options: Readonly<{
    direction: Direction;
    online: boolean;
    content: View.Content<Msg, Requirements>;
  }>,
): View.Content<Msg, Requirements | FrameServices> => {
  const { direction, online, content } = options;
  return DirectionProvider(html, {
    props: { direction },
    view: () =>
      html.div
        .attrs({ "data-slot": "app-frame", dir: direction })
        .children(
          ...frameNotices(html, online),
          content,
          html.div.attrs({ "aria-live": "polite" }).children(LateToasts(html, {})),
          LateQuestion(html, {}),
        ),
  });
};
