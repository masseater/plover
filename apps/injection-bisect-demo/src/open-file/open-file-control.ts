import type { detect } from "@r_masseater/injection-bisect";
import { formatList, verbatim } from "@r_masseater/plover";
import { Cluster, FileButton, Text } from "@r_masseater/plover/ui";
import { Array as Arr, Option, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import { Opening } from "#/inspection/index.ts";
import type { OpeningState } from "#/inspection/index.ts";

type Unreadable = NonNullable<Parameters<typeof detect>[1]["unreadable"]>[number];

type LocalizedText = ReturnType<typeof verbatim>;

/** @hime5 injection-bisect-demo.open-file-control.shown-names */
const SHOWN_NAMES = 3;

/** @hime5 injection-bisect-demo.open-file-control.names */
const NAMES: Intl.ListFormatOptions = { type: "unit", style: "long" };

const namesOf = (unreadable: readonly Unreadable[]): LocalizedText => {
  const [shown, rest] = pipe(
    unreadable,
    Arr.map(({ name }) => verbatim(name)),
    Arr.splitAt(SHOWN_NAMES),
  );
  if (Arr.isReadonlyArrayEmpty(rest)) {
    return formatList(shown, NAMES);
  }
  return formatList([...shown, messages.text("others", { count: rest.length })], NAMES);
};

const statusOf = (opening: OpeningState): LocalizedText =>
  Opening.match(opening, {
    Idle: () => verbatim(""),
    Reading: ({ name }) => messages.text("readingFile", { name }),
    Failed: ({ name, reason }) => messages.text("unreadableFile", { name, reason }),
    Partial: ({ unreadable }) => messages.text("unreadParts", { names: namesOf(unreadable) }),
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
}>): ReturnType<Html.H<Msg>["div"]["attr"]> =>
  Cluster(html.div, { gap: "sm" }).children(
    FileButton(html, { label: messages.text("open"), accept: Option.none(), onChoose }),
    Text(html.output, { size: "xs", quiet: true }).children(statusOf(opening)),
  );
