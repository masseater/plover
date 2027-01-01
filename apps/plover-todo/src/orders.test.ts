import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect, Schema } from "effect";
import type { Page } from "playwright-core";
import { expect, test } from "vite-plus/test";

import { messages } from "./messages.ts";

/** @hime5 plover-todo.orders.test.total */
const TOTAL = String(messages.text("total"));

const { built, withMiniflare, withBrowser } = ploverTodo;

const promised = <Value>(run: () => Promise<Value>): Effect.Effect<Value> => Effect.promise(run);

/** @hime5 plover-todo.orders.test.shown */
const Shown = Schema.Struct({
  search: Schema.String,
  sorted: Schema.Array(Schema.String),
  heads: Schema.Array(Schema.String),
  lead: Schema.String,
});

/** @hime5 plover-todo.orders.test.reading */
const READING = `(() => {
  const heads = [...document.querySelectorAll("th[scope=col]")];
  return {
    search: location.search,
    sorted: heads.filter((head) => /ing$/.test(head.ariaSort)).map((head) => head.textContent + " " + head.ariaSort),
    heads: heads.map((head) => head.textContent),
    lead: document.querySelector("th[scope=row]").textContent,
  };
})()`;

const read = (page: Page): Effect.Effect<typeof Shown.Type, Schema.SchemaError> =>
  promised(() => page.evaluate(READING)).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Shown)));

/** @hime5 plover-todo.orders.test.opened */
const opened = Effect.gen(function* running() {
  yield* built;
  const miniflare = yield* withMiniflare;
  const url = yield* promised(() => miniflare.ready);
  const browser = yield* withBrowser;
  const page = yield* promised(() => browser.newPage());
  yield* promised(() => page.goto(new URL("/orders", url).href, { waitUntil: "networkidle" }));
  return page;
});

const counted = (page: Page, count: string): Effect.Effect<void> =>
  promised(() => page.locator("main [role=status]").getByText(count, { exact: true }).waitFor());

const pressed = (page: Page, name: string): Effect.Effect<void> =>
  promised(() => page.locator("main").getByRole("button", { name, exact: true }).click());

const led = (page: Page, lead: string): Effect.Effect<void> =>
  promised(() => page.getByRole("rowheader", { name: lead, exact: true }).waitFor());

const filtered = (page: Page): Effect.Effect<void> =>
  Effect.gen(function* filters() {
    yield* promised(() => page.getByRole("combobox", { name: "State" }).selectOption("waiting"));
    yield* promised(() => page.getByRole("spinbutton").fill("1000"));
    yield* pressed(page, "Filter");
    yield* counted(page, "All 9 shown");
  });

const sortedByTotal = (page: Page): Effect.Effect<void> =>
  Effect.gen(function* sorts() {
    yield* pressed(page, TOTAL);
    yield* led(page, "Notebook 0");
    yield* pressed(page, TOTAL);
    yield* led(page, "Eraser 44");
  });

test("a list keeps its order and filters in the URL, so opening the URL again shows the same rows", () =>
  Effect.gen(function* listed() {
    const page = yield* opened;
    yield* sortedByTotal(page);
    yield* filtered(page);
    const before = yield* read(page);
    yield* promised(() => page.reload({ waitUntil: "networkidle" }));
    const reloaded = yield* read(page);

    expect(before).toStrictEqual({
      search: "?state=waiting&least=1000&sort=-total",
      sorted: [`${TOTAL} descending`],
      heads: ["Item", "State", TOTAL],
      lead: "Eraser 44",
    });
    expect(reloaded).toStrictEqual(before);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

test("clearing the filters shows every row, and the back button brings the filters back", () =>
  Effect.gen(function* returned() {
    const page = yield* opened;
    yield* filtered(page);
    yield* pressed(page, "Clear the filters");
    yield* counted(page, "20 shown");
    const { search } = yield* read(page);
    yield* promised(() => page.goBack());
    yield* counted(page, "All 9 shown");
    const least = yield* promised(() => page.getByRole("spinbutton").inputValue());

    expect([search, least]).toStrictEqual(["", "1000"]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

test("a list loads the rest when asked and hides the columns a person turns off", () =>
  Effect.gen(function* grown() {
    const page = yield* opened;
    yield* pressed(page, "Show more");
    yield* counted(page, "40 shown");
    yield* pressed(page, "Show more");
    yield* counted(page, "All 45 shown");
    yield* promised(() => page.getByText("Columns", { exact: true }).click());
    yield* promised(() => page.getByRole("checkbox", { name: "State" }).click());
    yield* promised(() =>
      page.getByRole("columnheader", { name: "State" }).waitFor({ state: "detached" }),
    );
    const { heads } = yield* read(page);

    expect(heads).toStrictEqual(["Item", TOTAL]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
