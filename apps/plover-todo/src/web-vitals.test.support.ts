import { Effect, Schema } from "effect";

import { withBrowser } from "./todos.test.support.ts";

/** @hime5 plover-todo.web-vitals.test.support.recorder */
const RECORDER = `
globalThis.__vitals = { lcp: 0, cls: 0, inp: 0 };
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) globalThis.__vitals.lcp = entry.startTime;
}).observe({ type: "largest-contentful-paint", buffered: true });
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) if (!entry.hadRecentInput) globalThis.__vitals.cls += entry.value;
}).observe({ type: "layout-shift", buffered: true });
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) globalThis.__vitals.inp = Math.max(globalThis.__vitals.inp, entry.duration);
}).observe({ type: "event", buffered: true, durationThreshold: 16 });
`;

/** @hime5 plover-todo.web-vitals.test.support.read */
const READ = "globalThis.__vitals";

/** @hime5 plover-todo.web-vitals.test.support.vitals */
const Vitals = Schema.Struct({ lcp: Schema.Finite, cls: Schema.Finite, inp: Schema.Finite });

const decodeVitals = Schema.decodeUnknownEffect(Vitals);

/** @internal */
export const measuredVitals = (url: URL): Effect.Effect<typeof Vitals.Type, Schema.SchemaError> =>
  Effect.gen(function* measure() {
    const browser = yield* withBrowser;
    const page = yield* Effect.promise(() => browser.newPage());
    yield* Effect.promise(() => page.addInitScript(RECORDER));
    yield* Effect.promise(() => page.goto(url.href, { waitUntil: "networkidle" }));
    yield* Effect.promise(() => page.click("#add"));
    yield* Effect.promise(() => page.locator("#todos li").filter({ hasText: "second" }).waitFor());
    const recorded = yield* Effect.promise((): Promise<unknown> => page.evaluate(READ));
    return yield* decodeVitals(recorded);
  }).pipe(Effect.scoped);
