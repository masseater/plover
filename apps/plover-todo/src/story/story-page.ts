import { plain, verbatim } from "@r_masseater/plover";
import {
  Act,
  Badge,
  ButtonLink,
  ChapterBar,
  ChapterPane,
  ChatAttachment,
  ChatAvatar,
  ChatBody,
  ChatHeader,
  ChatMessage,
  ChatPost,
  ChatReaction,
  ChatReactions,
  ChatWelcome,
  Cluster,
  Cue,
  Heading,
  Layers,
  List,
  MainRegion,
  Overlay,
  ShownWith,
  Sticky,
  Surface,
  Text,
} from "@r_masseater/plover/ui";
import { Array as Arr, Record as Rec, Schema, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { messages } from "#/messages.ts";

import { CHAPTERS, story } from "./chapters.ts";
import type { Chapter } from "./chapters.ts";
import { beacon, field, shout, walker } from "./relay.act.ts";

/** @hime5 plover-todo.story.shown */
type Shown = View.Content<never>;

/** @hime5 plover-todo.story.passed */
const PASSED = story.held("relay", { from: 0.4, to: 0.5 });

/** @hime5 plover-todo.story.shouted */
const SHOUTED = story.on("field", { from: 0.4, to: 0.8 });

/** @hime5 plover-todo.story.onward */
const ONWARD = "Run along with everyone up to the very end";

/** @hime5 plover-todo.story.preview */
const PREVIEW = "The second runner waited behind the old bridge until the baton came around";

const nameOf = (html: Html.H<never>, name: Chapter): Shown => {
  const title = Text(html.span, { bold: true });
  return ChatHeader(html.div).children(title.children(verbatim(CHAPTERS[name])));
};

const chapterBar = (html: Html.H<never>): Shown => {
  const names = pipe(
    Rec.keys(CHAPTERS),
    Arr.map((name) => {
      const cue = Cue(html.div, { during: story.reading(name), effect: "shown" });
      return cue.children(nameOf(html, name));
    }),
  );
  return ChapterBar(html.div).children(Layers(html.div).children(...names));
};

const chapter = (html: Html.H<never>, name: Chapter, children: readonly Shown[]): Shown => {
  const still = ShownWith(Sticky(html.div, { offset: "none" }), "still");
  const pane = ChapterPane(html.div).children(still.children(nameOf(html, name)), ...children);
  return story.Chapter(html.section, name).children(pane);
};

const said = (html: Html.H<never>, words: string, figure: readonly Shown[]): Shown => {
  const name = Text(html.span, { bold: true }).children(verbatim("Plover"));
  const time = Text(html.span, { size: "xs", tone: "muted" }).children(verbatim("12:00"));
  const body = ChatBody(html.div).children(
    Cluster(html.p, { gap: "sm", align: "start" }).children(name, time),
    Text(html.p).children(verbatim(words)),
    ...figure,
  );
  return ChatMessage(html.div).children(ChatAvatar(html.span).children(verbatim("P")), body);
};

const batonOf = (html: Html.H<never>): Shown => {
  const badge = Overlay(Badge(html.span, { tone: "primary" }), { at: "top-end" });
  const card = Surface(html.div).children(
    Heading(html, { level: 2, plain: true }).children(verbatim("Second runner")),
    Cue(badge, { during: PASSED, effect: "pop-in" }).children(verbatim("Passed")),
  );
  const walked = Act(html.div, walker, { during: story.held("relay", { from: 0, to: 1 }) });
  return ChatAttachment(html.div, { width: "md" }).children(card, walked);
};

const start = (html: Html.H<never>): Shown => {
  const thumb = ChatReaction(html.span).children(verbatim("👍 2"));
  const ready = [Act(html.span, beacon), ChatReactions(html.p).children(thumb)];
  const onward = ButtonLink(html, { href: "#relay", size: "lg", round: true });
  const title = ChatWelcome(html.div).children(
    Heading(html, { level: 1 }).children(messages.text("story")),
    onward.children(verbatim(ONWARD)),
  );
  return chapter(html, "start", [title, said(html, "Ready?", ready)]);
};

const relay = (html: Html.H<never>): Shown => {
  const running = Act(html.div, field, { line: story.line("field") });
  return chapter(html, "relay", [
    said(html, "Here comes the baton.", [batonOf(html)]),
    ShownWith(running, "motion"),
    Act(html.div, shout, { during: SHOUTED }),
  ]);
};

const postOf = (html: Html.H<never>): Shown => {
  const line = Cluster(Text(html.p, { size: "sm" }), { gap: "xs", nowrap: true });
  const preview = Text(html.span, { tone: "muted", truncate: true }).children(verbatim(PREVIEW));
  const post = ChatPost(html.li).children(
    Heading(html, { level: 2, plain: true }).children(verbatim("Notes from the last run")),
    line.children(preview),
  );
  return ChatAttachment(html.div, { width: "md" }).children(List(html.ul).children(post));
};

/** @stability experimental */
export const StoryPage = plain("StoryPage", Schema.Struct({}), (html) => {
  const goal = chapter(html, "goal", [said(html, "We made it.", [postOf(html)])]);
  return story
    .Scope(html.div)
    .children(MainRegion(html).children(chapterBar(html), start(html), relay(html), goal));
});
