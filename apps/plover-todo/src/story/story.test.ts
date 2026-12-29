import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect, Record as Rec, Schema, pipe } from "effect";
import type { BrowserContextOptions, Page } from "playwright-core";
import { expect, test } from "vite-plus/test";

import { CHAPTERS } from "./chapters.ts";

const { built, withMiniflare, withBrowser } = ploverTodo;

/** @hime5 plover-todo.story.test.screen */
const SCREEN = { width: 1280, height: 800 };

/** @hime5 plover-todo.story.test.stops */
const STOPS = { start: 0, passing: 2.5, passed: 4.5, goal: 6 };

/** @hime5 plover-todo.story.test.next-screen */
const NEXT_SCREEN = 1;

/** @hime5 plover-todo.story.test.seen */
const SEEN = `JSON.stringify((() => {
  const solid = (element) =>
    element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const read = (selector, kept = solid) =>
    [...document.querySelectorAll(selector)].filter(kept).map(({ textContent }) => textContent).join();
  const atTop = (element) => solid(element) && element.getBoundingClientRect().top === 0;
  return {
    bar: read('[data-slot="chapter-bar"] [data-cue]'),
    stuck: read("[data-sticky]", atTop),
    badge: read('[data-cue="pop-in"]'),
    cover: read('[data-act-shape="cover"]'),
    field: read('[data-act-shape="screen"] li'),
  };
})())`;

/** @hime5 plover-todo.story.test.seen-words */
const Seen = pipe(Schema.Record(Schema.String, Schema.String), Schema.fromJsonString);

const promised = <Value>(run: () => Promise<Value>): Effect.Effect<Value> => Effect.promise(run);

const seenAt =
  (page: Page) =>
  (screens: number): Effect.Effect<typeof Seen.Type, Schema.SchemaError> =>
    promised(() =>
      page.evaluate(`new Promise((resolve) => {
        scrollTo({ top: innerHeight * ${String(screens)}, behavior: "instant" });
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      })`),
    ).pipe(
      Effect.andThen(promised(() => page.evaluate(SEEN))),
      Effect.flatMap(Schema.decodeUnknownEffect(Seen)),
    );

/** @hime5 plover-todo.story.test.fields */
const FIELDS = "Baton one,Baton two";

const onStory = <Value, Failure>(
  options: BrowserContextOptions,
  watch: (page: Page) => Effect.Effect<Value, Failure>,
): Promise<Value> =>
  Effect.gen(function* story() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const url = yield* promised(() => miniflare.ready);
    const browser = yield* withBrowser;
    const page = yield* promised(() => browser.newPage({ viewport: SCREEN, ...options }));
    yield* promised(() => page.goto(new URL("/story", url).href, { waitUntil: "networkidle" }));
    return yield* watch(page);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise);

test("the bar names the chapter in view, a cue waits for its moment, and a cover act plays only during its own", () =>
  expect(
    onStory({}, (page) => {
      const stops = pipe(STOPS, Rec.map(seenAt(page)));
      return Effect.all(stops, { concurrency: 1 });
    }),
  ).resolves.toStrictEqual({
    start: { bar: CHAPTERS.start, stuck: "", badge: "", cover: "", field: FIELDS },
    passing: { bar: CHAPTERS.relay, stuck: "", badge: "", cover: "Go!", field: FIELDS },
    passed: { bar: CHAPTERS.relay, stuck: "", badge: "Passed", cover: "", field: FIELDS },
    goal: { bar: CHAPTERS.goal, stuck: "", badge: "Passed", cover: "", field: FIELDS },
  }));

test("a reader who asks for less motion gets a heading that sticks per chapter and what stands in for the motion", () =>
  expect(
    onStory({ reducedMotion: "reduce" }, (page) => seenAt(page)(NEXT_SCREEN)),
  ).resolves.toStrictEqual({
    bar: "",
    stuck: CHAPTERS.relay,
    badge: "Passed",
    cover: "Go!",
    field: "",
  }));

test("a box act on an inline element keeps its width, and a cluster keeps its own alignment", () =>
  expect(
    onStory({}, (page) =>
      promised(() =>
        page.evaluate(`[
          document.querySelector('[data-act-shape="box"]').getBoundingClientRect().width,
          getComputedStyle(document.querySelector('[data-slot="cluster"]')).alignItems,
        ].join()`),
      ),
    ),
  ).resolves.toBe("48,start"));
