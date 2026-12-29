import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Array as Arr, Effect, Number as Num, Schema, Struct, pipe } from "effect";
import type { BrowserContextOptions, Page } from "playwright-core";
import { expect, test } from "vite-plus/test";

import { climb } from "./stage.act.ts";

const { built, withMiniflare, withBrowser } = ploverTodo;

/** @hime5 plover-todo.stage.test.screen */
const SCREEN = { width: 1280, height: 800 };

/** @hime5 plover-todo.stage.test.screens */
const SCREENS = Num.increment(climb.clock.seconds);

/** @hime5 plover-todo.stage.test.scroll */
const SCROLL = { start: 0, middle: 0.5, end: 1 };

/** @hime5 plover-todo.stage.test.shown */
const SHOWN = `JSON.stringify((() => {
  const visible = (element) => getComputedStyle(element).visibility === "visible";
  const [drop, climb] = document.querySelectorAll('[data-slot="act"]');
  const [, floor, ...blocks] = drop.querySelectorAll('[data-slot="act-stage"] > div > span');
  const ground = floor.getBoundingClientRect().top;
  return {
    count: [...climb.querySelectorAll("p")].filter(visible).map(({ textContent }) => textContent).join(),
    landed: blocks.every((block) => Math.abs(block.getBoundingClientRect().bottom - ground) < 2),
    screens: Math.round(climb.offsetHeight / innerHeight),
  };
})())`;

/** @hime5 plover-todo.stage.test.stage */
const Stage = pipe(
  Schema.Struct({ count: Schema.String, landed: Schema.Boolean, screens: Schema.Finite }),
  Schema.fromJsonString,
);

const promised = <Value>(run: () => Promise<Value>): Effect.Effect<Value> => Effect.promise(run);

const shownOn = (page: Page): Effect.Effect<typeof Stage.Type, Schema.SchemaError> =>
  promised(() => page.evaluate(SHOWN)).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Stage)));

const scrolledTo =
  (page: Page) =>
  (part: number): Effect.Effect<typeof Stage.Type, Schema.SchemaError> =>
    promised(() =>
      page.evaluate(`new Promise((resolve) => {
        const { top, height } = document.querySelector('[data-act="scrolled"]').getBoundingClientRect();
        scrollTo({ top: scrollY + top + (height - innerHeight) * ${String(part)}, behavior: "instant" });
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      })`),
    ).pipe(Effect.andThen(shownOn(page)));

const onStage = <Value, Failure>(
  options: BrowserContextOptions,
  watch: (page: Page) => Effect.Effect<Value, Failure>,
): Promise<Value> =>
  Effect.gen(function* stage() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const url = yield* promised(() => miniflare.ready);
    const browser = yield* withBrowser;
    const page = yield* promised(() => browser.newPage({ viewport: SCREEN, ...options }));
    yield* promised(() => page.goto(new URL("/stage", url).href, { waitUntil: "networkidle" }));
    return yield* watch(page);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise);

test("a scrolled act follows the scroll and keeps its last frame, words that change included", () =>
  expect(
    onStage({}, (page) =>
      Effect.forEach(Struct.keys(SCROLL), (place) => scrolledTo(page)(SCROLL[place]), {
        concurrency: 1,
      }).pipe(
        Effect.map((stages) =>
          pipe(
            stages,
            Arr.map(({ count, screens }) => ({ count, screens })),
          ),
        ),
      ),
    ),
  ).resolves.toStrictEqual([
    { count: "3", screens: SCREENS },
    { count: "2", screens: SCREENS },
    { count: "1", screens: SCREENS },
  ]));

test("a timed act plays once it is seen and rests on its last frame", () =>
  expect(
    onStage({}, (page) =>
      Effect.gen(function* played() {
        const early = yield* shownOn(page);
        yield* promised(() =>
          page.evaluate(
            "Promise.all(document.querySelector('[data-act=\"timed\"]').getAnimations({ subtree: true }).map(({ finished }) => finished)).then(() => true)",
          ),
        );
        const late = yield* shownOn(page);
        return [early.landed, late.landed];
      }),
    ),
  ).resolves.toStrictEqual([false, true]));

test("a reader who asks for less motion gets the still frame on one screen", () =>
  expect(onStage({ reducedMotion: "reduce" }, shownOn)).resolves.toStrictEqual({
    count: "1",
    landed: true,
    screens: 1,
  }));

test("without JavaScript a timed act shows its still frame", () =>
  expect(
    onStage({ javaScriptEnabled: false }, (page) =>
      shownOn(page).pipe(Effect.map(({ landed }) => landed)),
    ),
  ).resolves.toBe(true));
