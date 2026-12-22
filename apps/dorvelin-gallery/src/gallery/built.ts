import type { Html } from "effect/ui/html";

/** @internal */
export type Built<Msg, Tag extends keyof HTMLElementTagNameMap> = Html.Element<
  Msg,
  never,
  Html.EventsOf<Tag>,
  HTMLElementTagNameMap[Tag],
  Tag
>;
