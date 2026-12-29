import type { RegisteredTone } from "@r_masseater/plover-model/app-definition";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { pulseStepOf, Pulse } from "#/layout/index.ts";
import { flagged, styled } from "#/mark-element/index.ts";
import type { Attributed, Edge, HtmlElement, Size } from "#/mark-element/index.ts";

/** @stability experimental */
export const ChatMessage = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ tone?: RegisteredTone }> = {},
): Out => styled(element, "chat-message", { "data-tone": options.tone });

/** @stability experimental */
export const ChatLine = <Out>(element: Attributed<Out>): Out => styled(element, "chat-line");

/** @stability experimental */
export const ChatEvent = <Out>(element: Attributed<Out>): Out => styled(element, "chat-event");

/** @stability experimental */
export const ChatIndent = <Out>(element: Attributed<Out>): Out => styled(element, "chat-indent");

/** @stability experimental */
export const ChatBubble = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ tone?: RegisteredTone; side?: Edge }> = {},
): Out =>
  styled(element, "chat-bubble", {
    "data-tone": options.tone ?? "secondary",
    "data-side": options.side ?? "start",
  });

/** @stability experimental */
export const ChatComposer = <Out>(element: Attributed<Out>): Out =>
  styled(element, "chat-composer");

/** @stability experimental */
export const ChatHeader = <Out>(element: Attributed<Out>): Out => styled(element, "chat-header");

/** @stability experimental */
export const ChatTopic = <Out>(element: Attributed<Out>): Out => styled(element, "chat-topic");

/** @stability experimental */
export const ChatWelcome = <Out>(element: Attributed<Out>): Out => styled(element, "chat-welcome");

/** @stability experimental */
export const ChatPost = <Out>(element: Attributed<Out>): Out => styled(element, "chat-post");

/** @stability experimental */
export const ChatFigure = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ tone?: RegisteredTone }> = {},
): Out => styled(element, "chat-figure", { "data-tone": options.tone ?? "card" });

/** @stability experimental */
export const ChatAside = <Out>(element: Attributed<Out>): Out => styled(element, "chat-aside");

/** @stability experimental */
export const ChatReply = <Out>(element: Attributed<Out>): Out => styled(element, "chat-reply");

/** @stability experimental */
export const ChatAvatar = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ tone?: RegisteredTone; size?: Size }> = {},
): Out =>
  styled(element, "chat-avatar", {
    "aria-hidden": "true",
    "data-tone": options.tone ?? "secondary",
    "data-size": options.size ?? "md",
  });

/** @stability experimental */
export const ChatBody = <Out>(element: Attributed<Out>): Out => styled(element, "chat-body");

/** @stability experimental */
export const ChatAttachment = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ tone?: RegisteredTone; width?: Size }> = {},
): Out =>
  styled(element, "chat-attachment", {
    "data-tone": options.tone,
    "data-width": options.width ?? "md",
  });

/** @stability experimental */
export const ChatReactions = <Out>(element: Attributed<Out>): Out =>
  styled(element, "chat-reactions");

/** @stability experimental */
export const ChatReaction = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ mine?: boolean }> = {},
): Out => styled(element, "chat-reaction", { "data-mine": flagged(options.mine) });

/** @stability experimental */
export const ChatDivider = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ tone?: RegisteredTone; side?: Edge }> = {},
): Out => styled(element, "chat-divider", { "data-tone": options.tone, "data-side": options.side });

/** @stability experimental */
export const ChatTyping = <Out>(element: Attributed<Out>): Out => styled(element, "chat-typing");

/** @hime5 plover.design-system.chat.dots */
const DOTS = ["first", "second", "third"];

/** @stability experimental */
export const ChatDots = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "span"> =>
  styled(html.span, "chat-dots", { "aria-hidden": "true" }).children(
    ...pipe(
      DOTS,
      Arr.map((_dot, index) => Pulse(html.span, { step: pulseStepOf(index) })),
    ),
  );
