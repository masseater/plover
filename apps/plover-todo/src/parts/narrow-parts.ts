import { verbatim } from "@r_masseater/plover";
import { ApiKeyInput, Cluster, FileButton, Link, Text, TopBar } from "@r_masseater/plover/ui";
import { Array as Arr, Option, pipe } from "effect";
import type { Redacted } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { PartMessage } from "./clear-everything.ts";
import type { Message } from "./clear-everything.ts";

/** @hime5 plover-todo.parts.sections */
const SECTIONS = ["Projects", "Notebooks", "Photographs", "Recordings", "Sketches", "About us"];

/** @internal */
export const LongTopBar = (html: Html.H<Message>): View.Content<Message> => {
  const links = pipe(
    SECTIONS,
    Arr.map((section) =>
      html.li.key(section).children(Link(html, { href: "#main" }).children(verbatim(section))),
    ),
  );
  const list = Text(Cluster(html.ul, { justify: "center", gap: "lg" }), { size: "sm", caps: true });
  const nav = html.nav.attr("aria-label", verbatim("Sections")).children(list.children(links));
  return TopBar(html.header).children(Link(html, { href: "/" }).children(verbatim("Todo")), nav);
};

/** @internal */
export const KeyAndFile = (
  html: Html.H<Message>,
  apiKey: Redacted.Redacted,
): View.Content<Message> =>
  Cluster(html.div, { align: "end" }).children(
    ApiKeyInput(html, {
      label: verbatim("Service key"),
      apiKey,
      onChange: (typed) => PartMessage.TypedKey({ apiKey: typed }),
    }),
    FileButton(html, {
      label: verbatim("Open a file"),
      accept: Option.none(),
      onChoose: () => PartMessage.Answered({ said: "chosen" }),
    }),
  );
