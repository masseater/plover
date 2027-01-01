import { fileURLToPath } from "node:url";

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { palettesFromSeed } from "@r_masseater/plover/theme";
import { Array as Arr, Effect, FileSystem, Schema, Struct, pipe } from "effect";
import type { Browser, Page } from "playwright-core";
import { expect, test } from "vite-plus/test";

import { messages } from "./messages.ts";

const { built, withMiniflare, withBrowser } = ploverTodo;

/** @hime5 plover-todo.parts.test.offered */
const OFFERED = `
globalThis.offered = new Map();
Object.defineProperty(document, "modelContext", {
  value: { registerTool: async (tool) => { offered.set(tool.name, tool); } },
});
`;

/** @hime5 plover-todo.parts.test.axe */
const AXE = pipe(
  FileSystem.FileSystem,
  Effect.flatMap((fs) => fs.readFileString(fileURLToPath(import.meta.resolve("axe-core")))),
);

/** @hime5 plover-todo.parts.test.violations */
const VIOLATIONS = `
axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] })
  .then(({ violations }) => violations.flatMap(({ id, nodes }) =>
    nodes.map(({ html, failureSummary }) => id + " " + html.slice(0, 200) + " " + failureSummary)))
`;

/** @hime5 plover-todo.parts.test.outcome */
const Outcome = Schema.Struct({
  outcome: Schema.String,
  reason: Schema.optional(Schema.String),
});

/** @hime5 plover-todo.parts.test.acted */
const Acted = Schema.Struct({ ok: Schema.Boolean, steps: Schema.Array(Outcome) });

/** @hime5 plover-todo.parts.test.step */
const Step = Schema.Struct({ part: Schema.String, value: Schema.Unknown });

/** @hime5 plover-todo.parts.test.steps */
const Steps = pipe(Schema.Array(Step), Schema.fromJsonString);

const promised = <Value>(run: () => Promise<Value>): Effect.Effect<Value> => Effect.promise(run);

/** @hime5 plover-todo.parts.test.pages */
const PAGES = { parts: "/parts", orders: "/orders" } as const;

const openPage = (
  browser: Browser,
  url: URL,
  {
    colorScheme,
    shown = "parts",
  }: Readonly<{
    colorScheme: keyof ReturnType<typeof palettesFromSeed>;
    shown?: keyof typeof PAGES;
  }>,
): Effect.Effect<Page> =>
  Effect.gen(function* opened() {
    const page = yield* promised(() => browser.newPage({ colorScheme }));
    yield* promised(() => page.addInitScript(OFFERED));
    yield* promised(() => page.goto(new URL(PAGES[shown], url).href, { waitUntil: "networkidle" }));
    const heading = page.getByRole("heading", { name: String(messages.text(shown)) });
    yield* promised(() => heading.waitFor());
    return page;
  });

const acted = (
  page: Page,
  steps: readonly Readonly<{ part: string; value: unknown }>[],
): Effect.Effect<typeof Acted.Type, Schema.SchemaError> =>
  pipe(
    Schema.encodeEffect(Steps)(steps),
    Effect.flatMap((json) =>
      promised(() => page.evaluate(`offered.get("screen_act").execute({ steps: ${json} })`)),
    ),
    Effect.flatMap(Schema.decodeUnknownEffect(Acted)),
  );

/** @hime5 plover-todo.parts.test.opened */
const opened = Effect.gen(function* running() {
  yield* built;
  const miniflare = yield* withMiniflare;
  const url = yield* promised(() => miniflare.ready);
  const browser = yield* withBrowser;
  return { browser, url };
});

test("every part plover adds and a list of a query pass WCAG 2.2 AA with the theme of the app, in light and in dark", () =>
  Effect.gen(function* checked() {
    const { browser, url } = yield* opened;
    const axe = yield* AXE;
    const schemes = Struct.keys(palettesFromSeed({ primaryHue: 0 }));
    const found = yield* Effect.forEach(
      Arr.cartesian(schemes, Struct.keys(PAGES)),
      ([colorScheme, shown]) =>
        Effect.gen(function* inScheme() {
          const page = yield* openPage(browser, url, { colorScheme, shown });
          yield* promised(() => page.evaluate(axe));
          return yield* promised(() => page.evaluate(VIOLATIONS));
        }),
      { concurrency: 1 },
    );

    expect(found).toStrictEqual([[], [], [], []]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

const clearedByPerson = (page: Page): Effect.Effect<typeof Acted.Type, Schema.SchemaError> =>
  Effect.gen(function* clears() {
    const dialog = page.getByRole("alertdialog");
    yield* promised(() => page.click("#clear"));
    yield* promised(() => dialog.waitFor());
    const refused = yield* acted(page, [{ part: "Clear everything?", value: true }]);
    yield* promised(() => dialog.getByText("Clear", { exact: true }).click());
    yield* promised(() => page.locator("#said").filter({ hasText: "cleared" }).waitFor());
    yield* promised(() => page.locator("[data-slot=toast-title]").getByText("Cleared").waitFor());
    return refused;
  });

/** @hime5 plover-todo.parts.test.on-top */
const ON_TOP = `
[...document.querySelectorAll("#clear")].map((button) => {
  const { x, y, width, height } = button.getBoundingClientRect();
  return button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
})
`;

test("a layer covers the moving layer before it, so its button takes the click", () =>
  Effect.gen(function* covered() {
    const { browser, url } = yield* opened;
    const page = yield* openPage(browser, url, { colorScheme: "light" });
    yield* promised(() => page.locator("#clear").scrollIntoViewIfNeeded());
    const onTop = yield* promised(() => page.evaluate(ON_TOP));

    expect(onTop).toStrictEqual([true]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

/** @hime5 plover-todo.parts.test.changes */
const CHANGES = [
  { part: "Colors", value: ["green"] },
  { part: "Stars", value: 4.5 },
  { part: "Owner", value: "bob" },
  { part: "Note", value: "Bring the plan" },
];

test("an agent operates the parts of a plover page next to the tools of the server, and a person answers what destroys", () =>
  Effect.gen(function* operated() {
    const { browser, url } = yield* opened;
    const page = yield* openPage(browser, url, { colorScheme: "light" });
    const tools = yield* promised(() => page.evaluate("[...offered.keys()]"));
    const changed = yield* acted(page, CHANGES);
    const refused = yield* clearedByPerson(page);

    expect(tools).toStrictEqual(
      expect.arrayContaining(["screen_list", "screen_search", "screen_act"]),
    );
    expect(changed).toMatchObject({ ok: true });
    expect(refused.steps).toMatchObject([{ outcome: "needs-person", reason: "Clear everything?" }]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

/** @hime5 plover-todo.parts.test.narrow */
const NARROW = { width: 390, height: 844 };

/** @hime5 plover-todo.parts.test.laid-out */
const LAID_OUT = `
(() => {
  const bar = document.querySelector("header").getBoundingClientRect();
  const inBar = [...document.querySelectorAll("header a")].filter((link) => {
    const { top, bottom } = link.getBoundingClientRect();
    return link.getClientRects().length === 1 && top >= bar.top && bottom <= bar.bottom;
  });
  return {
    beyondScreen: document.documentElement.scrollWidth - innerWidth,
    linksInBar: inBar.map((link) => link.textContent),
    keyLabels: [...document.querySelector("main input[type=password]").labels].map((label) => label.textContent),
  };
})()
`;

test("on a phone the page is as wide as the screen, the top bar holds every link and the key field shows its label", () =>
  Effect.gen(function* fits() {
    const { browser, url } = yield* opened;
    const page = yield* openPage(browser, url, { colorScheme: "light" });
    yield* promised(() => page.setViewportSize(NARROW));
    const laidOut = yield* promised(() => page.evaluate(LAID_OUT));

    expect(laidOut).toStrictEqual({
      beyondScreen: 0,
      linksInBar: [
        "Todo",
        "Projects",
        "Notebooks",
        "Photographs",
        "Recordings",
        "Sketches",
        "About us",
      ],
      keyLabels: ["Service key"],
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
