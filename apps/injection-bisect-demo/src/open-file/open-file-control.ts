import { FileButton } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import type { Unreadable } from "@r_masseater/injection-bisect";
import { Array as Arr, Option, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { COPY } from "#/config/index.ts";
import { Opening } from "#/inspection/index.ts";
import type { OpeningState } from "#/inspection/index.ts";

/** @hime5 injection-bisect-demo.open-file-control.shown-names */
const SHOWN_NAMES = 3;

/** @hime5 injection-bisect-demo.open-file-control.space */
const SPACE = "　";

const namesOf = (unreadable: readonly Unreadable[]): string => {
  const [shown, rest] = pipe(
    unreadable,
    Arr.map(({ name }) => name),
    Arr.splitAt(SHOWN_NAMES),
  );
  if (Arr.isReadonlyArrayEmpty(rest)) {
    return pipe(shown, Arr.join(SPACE));
  }
  return pipe([...shown, COPY.others(rest.length)], Arr.join(SPACE));
};

const statusOf = (opening: OpeningState): string =>
  Opening.match(opening, {
    Idle: () => "",
    Reading: ({ name }) => `${COPY.reading}: ${name}`,
    Failed: ({ name, reason }) => `${COPY.unreadable}: ${name} (${reason})`,
    Partial: ({ unreadable }) => `${COPY.unread}${SPACE}${namesOf(unreadable)}`,
  });

/** @stability experimental */
export const OpenFileControl = <Msg>({
  html,
  opening,
  onChoose,
}: Readonly<{
  html: Html.H<Msg>;
  opening: OpeningState;
  onChoose: (files: readonly File[]) => Msg;
}>): HtmlElement<Msg, "div"> =>
  html.div
    .class("flex items-center gap-2")
    .children(
      FileButton({ html, label: COPY.open, accept: Option.none(), onChoose }),
      html.output.class("text-muted-foreground text-xs").children(statusOf(opening)),
    );
