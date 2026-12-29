import { Array as Arr, Option, Record as Rec, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { styled, trait } from "#/mark-element/index.ts";
import type { Attributed, HtmlElement } from "#/mark-element/index.ts";

import { spanOver } from "./during.ts";
import type { During, Stretch } from "./during.ts";

interface Plot<Chapter extends string, Line extends string> {
  readonly chapters: Readonly<Record<Chapter, number>>;
  readonly acts?: readonly Line[];
}

/**
 * @stability experimental
 */
export interface Storyline<Chapter extends string, Line extends string> {
  readonly Scope: <Msg, Tag extends Html.ContainerTag>(
    element: HtmlElement<Msg, Tag>,
  ) => HtmlElement<Msg, Tag>;
  readonly Chapter: <Msg>(
    element: HtmlElement<Msg, "section">,
    name: Chapter,
  ) => HtmlElement<Msg, "section">;
  readonly reading: (name: Chapter) => During;
  readonly held: (name: Chapter, stretch: Stretch) => During;
  readonly line: (name: Line) => string;
  readonly on: (name: Line, stretch: Stretch) => During;
}

/** @hime5 plover.design-system.scroll-cues.passed */
const PASSED = "calc(100% - var(--ds-sticky-base, 0px))";

/** @hime5 plover.design-system.scroll-cues.whole-hold */
const WHOLE_HOLD = 1;

/** @hime5 plover.design-system.scroll-cues.screen */
const SCREEN = 100;

const lineOf = (name: string): string => `--story-${name}`;

const heldAt = (hold: number, part: number): string =>
  `contain calc(100% - ${String(SCREEN + hold * SCREEN * (WHOLE_HOLD - part))}svh)`;

const isEnd = (name: string, end: Option.Option<string>): boolean => Option.contains(end, name);

const readingSpan = (names: readonly string[], name: string): string => {
  const from = pipe(
    Option.liftPredicate("cover 0%", () => isEnd(name, Arr.head(names))),
    Option.getOrElse(() => `entry ${PASSED}`),
  );
  const until = pipe(
    Option.liftPredicate("cover 100%", () => isEnd(name, Arr.last(names))),
    Option.getOrElse(() => `contain ${PASSED}`),
  );
  return `${from} ${until}`;
};

/** @stability experimental */
export const storyline = <const Chapter extends string, const Line extends string = never>({
  chapters,
  acts = [],
}: Plot<Chapter, Line>): Storyline<Chapter, Line> => {
  const names = Rec.keys(chapters);
  const scope = pipe([...names, ...acts], Arr.map(lineOf), Arr.join(", "));
  return {
    Scope: (element) => trait(element, { "data-story": "" }).style({ "--story-scope": scope }),
    Chapter: (element, name) =>
      styled(element, "chapter", { id: name }).style({
        "--hold": String(chapters[name]),
        "--chapter-line": lineOf(name),
      }),
    reading: (name) => ({ line: lineOf(name), span: readingSpan(names, name) }),
    held: (name, { from, to }) => ({
      line: lineOf(name),
      span: `${heldAt(chapters[name], from)} ${heldAt(chapters[name], to)}`,
    }),
    line: lineOf,
    on: (name, stretch) => ({ line: lineOf(name), span: spanOver("contain", stretch) }),
  };
};

/** @stability experimental */
export const ChapterBar = <Out>(element: Attributed<Out>): Out => styled(element, "chapter-bar");

/** @stability experimental */
export const ChapterPane = <Out>(element: Attributed<Out>): Out => styled(element, "chapter-pane");
