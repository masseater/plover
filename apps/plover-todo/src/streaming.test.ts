import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect, Schema } from "effect";
import { expect, test } from "vite-plus/test";

import { messages } from "./messages.ts";

const { built, withMiniflare, withBrowser } = ploverTodo;

const promised = <Value>(run: () => Promise<Value>): Effect.Effect<Value> => Effect.promise(run);

/** @hime5 plover-todo.streaming.test.recorder */
const RECORDER = `
globalThis.seen = { heading: 0, runs: 0, lcp: 0, cls: 0, open: false };
const noted = () => {
  if (seen.heading === 0 && document.querySelector("h1")) seen.heading = performance.now();
  if (seen.runs === 0 && document.querySelector("#runs")) {
    seen.runs = performance.now();
    seen.open = document.readyState === "loading";
  }
};
new MutationObserver(noted).observe(document, { childList: true, subtree: true });
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) seen.lcp = entry.startTime;
}).observe({ type: "largest-contentful-paint", buffered: true });
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) if (!entry.hadRecentInput) seen.cls += entry.value;
}).observe({ type: "layout-shift", buffered: true });
`;

/** @hime5 plover-todo.streaming.test.seen */
const Seen = Schema.Struct({
  heading: Schema.Finite,
  runs: Schema.Finite,
  lcp: Schema.Finite,
  cls: Schema.Finite,
  open: Schema.Boolean,
  asked: Schema.Array(Schema.String),
  text: Schema.String,
});

/** @hime5 plover-todo.streaming.test.reading */
const READING = `({
  ...seen,
  asked: performance.getEntriesByType("resource").map(({ name }) => new URL(name).pathname).filter((path) => path.includes("/_api/")),
  text: document.querySelector("h1").textContent + " " + document.querySelector("#runs").textContent,
})`;

/** @hime5 plover-todo.streaming.test.slowness */
const SLOWNESS = 1000;

/** @hime5 plover-todo.streaming.test.nothing */
const NOTHING = 0;

/** @hime5 plover-todo.streaming.test.cls-budget */
const CLS_BUDGET = 0.1;

test("a page shows its frame before a slow query ends, and the same response brings the answer", () =>
  Effect.gen(function* streamed() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const url = yield* promised(() => miniflare.ready);
    const browser = yield* withBrowser;
    const page = yield* promised(() => browser.newPage());
    yield* promised(() => page.addInitScript(RECORDER));
    yield* promised(() => page.goto(new URL("/slow", url).href, { waitUntil: "networkidle" }));
    const seen = yield* promised(() => page.evaluate(READING)).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Seen)),
    );

    expect({
      frameFirst: seen.heading < SLOWNESS && seen.lcp > NOTHING && seen.lcp < SLOWNESS,
      answerLater: seen.open && seen.runs >= SLOWNESS,
      steady: seen.cls <= CLS_BUDGET,
      asked: seen.asked,
      text: seen.text,
    }).toStrictEqual({
      frameFirst: true,
      answerLater: true,
      steady: true,
      asked: [],
      text: `${messages.text("slow")} 1`,
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
