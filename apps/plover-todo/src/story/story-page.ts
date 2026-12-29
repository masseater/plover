import { plain, verbatim } from "@r_masseater/plover";
import {
  Act,
  Badge,
  ChapterBar,
  ChapterPane,
  ChatAttachment,
  ChatAvatar,
  ChatBody,
  ChatHeader,
  ChatMessage,
  ChatReaction,
  ChatReactions,
  ChatWelcome,
  Cluster,
  Cue,
  Heading,
  Layers,
  MainRegion,
  Overlay,
  ShownWith,
  Sticky,
  storyline,
  Surface,
  Text,
} from "@r_masseater/plover/ui";
import { Array as Arr, Record as Rec, Schema, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { messages } from "#/messages.ts";

import { beacon, field, shout, walker } from "./relay.act.ts";

/** @hime5 plover-todo.story.story */
const story = storyline({ chapters: { start: 0.2, relay: 1, goal: 0 }, acts: ["field"] });

/** @hime5 plover-todo.story.chapters */
const CHAPTERS = { start: "On your marks", relay: "Relay", goal: "Goal" } as const;

/** @hime5 plover-todo.story.chapter */
type Chapter = keyof typeof CHAPTERS;

/** @hime5 plover-todo.story.shown */
type Shown = View.Content<never>;

/** @hime5 plover-todo.story.passed */
const PASSED = story.held("relay", { from: 0.4, to: 0.5 });

/** @hime5 plover-todo.story.shouted */
const SHOUTED = story.on("field", { from: 0.4, to: 0.8 });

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
  const title = ChatWelcome(html.div).children(
    Heading(html, { level: 1 }).children(messages.text("story")),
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

/** @stability experimental */
export const StoryPage = plain("StoryPage", Schema.Struct({}), (html) => {
  const goal = chapter(html, "goal", [said(html, "We made it.", [])]);
  return story
    .Scope(html.div)
    .children(MainRegion(html).children(chapterBar(html), start(html), relay(html), goal));
});
