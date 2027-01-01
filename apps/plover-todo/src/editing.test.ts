import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { waitForSpans } from "@r_masseater/workers-otel/vitest-otlp";
import { Array as Arr, Deferred, Effect, Option, String as Str, pipe } from "effect";
import type { Scope } from "effect";
import type { Locator, Page, Route } from "playwright-core";
import { expect, test } from "vite-plus/test";

import { messages } from "./messages.ts";

const { built, withTracedMiniflare, withBrowser } = ploverTodo;

/** @hime5 plover-todo.editing.test.title */
const TITLE = 'input[name="title"]';

/** @hime5 plover-todo.editing.test.submit */
const SUBMIT = 'form button[type="submit"]';

/** @hime5 plover-todo.editing.test.items */
const ITEMS = "#todos li span";

/** @hime5 plover-todo.editing.test.dialog */
const DIALOG = '[role="alertdialog"]';

/** @hime5 plover-todo.editing.test.add-call */
const ADD_CALL = "**/_api/AddTodo";

/** @hime5 plover-todo.editing.test.list-call */
const LIST_CALL = "**/_api/ListTodos*";

/** @hime5 plover-todo.editing.test.failed */
const FAILED = 500;

/** @hime5 plover-todo.editing.test.held */
const HELD = "800 millis";

/** @hime5 plover-todo.editing.test.undo-window */
const UNDO_WINDOW = "6 seconds";

/** @hime5 plover-todo.editing.test.trace-id */
const TRACE_ID = /^[0-9a-f]{32}$/u;

/** @hime5 plover-todo.editing.test.trace-id-part */
const TRACE_ID_PART = 1;

const promised = <Value>(run: () => Promise<Value>): Effect.Effect<Value> => Effect.promise(run);

/** @hime5 plover-todo.editing.test.none */
const NONE = 0;

type Opened = Effect.Effect<
  Page,
  Effect.Error<typeof withTracedMiniflare>,
  Effect.Services<typeof withTracedMiniflare> | Scope.Scope
>;

const openPage = (path: string): Opened =>
  Effect.gen(function* opened() {
    const miniflare = yield* withTracedMiniflare;
    const url = yield* promised(() => miniflare.ready);
    const browser = yield* withBrowser;
    const page = yield* promised(() => browser.newPage());
    yield* promised(() => page.goto(new URL(path, url).href, { waitUntil: "networkidle" }));
    return page;
  });

const itemsOf = (page: Page): Effect.Effect<readonly string[]> =>
  promised(() => page.locator(ITEMS).allTextContents());

const present = (locator: Locator): Effect.Effect<boolean> =>
  promised(() => locator.count()).pipe(Effect.map((count) => count > NONE));

const typedAndSent = (page: Page, text: string): Effect.Effect<void> =>
  promised(() => page.keyboard.type(text)).pipe(
    Effect.andThen(promised(() => page.keyboard.press("Enter"))),
    Effect.andThen(promised(() => page.locator(ITEMS).filter({ hasText: text }).waitFor())),
  );

/** @hime5 plover-todo.editing.test.keyboard-only */
const keyboardOnly = Effect.gen(function* keyboard() {
  const page = yield* openPage("/");
  yield* promised(() => page.focus(SUBMIT));
  yield* promised(() => page.keyboard.press("Enter"));
  yield* promised(() => page.locator(`${TITLE}[aria-invalid="true"]`).waitFor());
  const afterEmpty = yield* present(page.locator(`${TITLE}:focus`));
  yield* typedAndSent(page, "third");
  const invalid = yield* present(page.locator(`${TITLE}[aria-invalid="true"]`));
  const items = yield* itemsOf(page);
  return { afterEmpty, invalid, items };
});

test("an empty submit moves the focus to the invalid field, and the keyboard alone adds a todo", () =>
  Effect.gen(function* run() {
    yield* built;
    const outcome = yield* keyboardOnly;

    expect(outcome).toStrictEqual({
      afterEmpty: true,
      invalid: false,
      items: ["first", "third"],
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

const held =
  (record: (url: string) => number) =>
  (route: Route): Promise<void> =>
    Effect.sync(() => record(route.request().url())).pipe(
      Effect.andThen(Effect.sleep(HELD)),
      Effect.andThen(promised(() => route.continue())),
      Effect.runPromise,
    );

const submittedTwice = (page: Page): Effect.Effect<boolean> => {
  const busy = present(page.locator("form[data-busy]"));
  return promised(() => page.click(SUBMIT)).pipe(
    Effect.andThen(busy),
    Effect.tap(() => promised(() => page.click(SUBMIT, { force: true }))),
    Effect.tap(() => promised(() => page.keyboard.press("Enter"))),
  );
};

/** @hime5 plover-todo.editing.test.double-submit */
const doubleSubmit = Effect.gen(function* twice() {
  const page = yield* openPage("/");
  const sent: string[] = [];
  yield* promised(() =>
    page.route(
      ADD_CALL,
      held((url) => sent.push(url)),
    ),
  );
  yield* promised(() => page.fill(TITLE, "once"));
  const busy = yield* submittedTwice(page);
  yield* promised(() => page.locator(ITEMS).filter({ hasText: "once" }).waitFor());
  yield* Effect.sleep(HELD);
  const items = yield* itemsOf(page);
  return { busy, sent: sent.length, items };
});

test("a command form sends one command however often it is submitted while the command runs", () =>
  Effect.gen(function* run() {
    yield* built;
    const outcome = yield* doubleSubmit;

    expect(outcome).toStrictEqual({ busy: true, sent: 1, items: ["first", "once"] });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

const removeButton = (page: Page): Locator =>
  page.locator("#todos li").filter({ hasText: "first" }).getByRole("button");

const dialogButton = (page: Page, name: string): Effect.Effect<void> =>
  promised(() => page.locator(DIALOG).getByRole("button", { name }).click());

const dismissed = (page: Page): Effect.Effect<readonly string[]> =>
  promised(() => removeButton(page).click()).pipe(
    Effect.andThen(promised(() => page.locator(DIALOG).waitFor())),
    Effect.andThen(promised(() => page.keyboard.press("Escape"))),
    Effect.andThen(promised(() => page.locator(DIALOG).waitFor({ state: "detached" }))),
    Effect.andThen(itemsOf(page)),
  );

const answeredLate =
  (answered: Deferred.Deferred<boolean>) =>
  (route: Route): Promise<void> =>
    promised(() => route.fetch()).pipe(
      Effect.tap(Deferred.succeed(answered, true)),
      Effect.tap(Effect.sleep(HELD)),
      Effect.flatMap((response) => promised(() => route.fulfill({ response }))),
      Effect.runPromise,
    );

const removedMeanwhile = (page: Page): Effect.Effect<void> => {
  const remaining = page.locator(ITEMS).filter({ hasText: "second" });
  const confirm = messages.text("remove");
  return promised(() => removeButton(page).click()).pipe(
    Effect.andThen(dialogButton(page, confirm)),
    Effect.andThen(promised(() => remaining.waitFor())),
  );
};

/** @hime5 plover-todo.editing.test.crossed-answers */
const crossedAnswers = Effect.gen(function* crossed() {
  const page = yield* openPage("/");
  const answered = yield* Deferred.make<boolean>();
  yield* promised(() => page.route(ADD_CALL, answeredLate(answered), { times: 1 }));
  const landed = page.waitForResponse(ADD_CALL);
  yield* promised(() => page.click("#add"));
  yield* Deferred.await(answered);
  yield* removedMeanwhile(page);
  yield* promised(() => landed);
  yield* Effect.sleep(HELD);
  return yield* itemsOf(page);
});

test("a todo that was removed does not come back when the answer of an earlier add arrives late", () =>
  Effect.gen(function* run() {
    yield* built;
    const items = yield* crossedAnswers;

    expect(items).toStrictEqual(["second"]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

/** @hime5 plover-todo.editing.test.confirmed-remove */
const confirmedRemove = Effect.gen(function* remove() {
  const page = yield* openPage("/");
  const kept = yield* dismissed(page);
  yield* promised(() => removeButton(page).click());
  yield* dialogButton(page, messages.text("remove"));
  yield* promised(() => page.locator("#todos").waitFor({ state: "detached" }));
  const spans = yield* waitForSpans({ where: (found) => found.name === "RemoveTodo" });
  const removed = yield* itemsOf(page);
  return { kept, removed, traced: Arr.isReadonlyArrayNonEmpty(spans) };
});

test("a destructive command runs only after its confirmation dialog, which Escape dismisses", () =>
  Effect.gen(function* run() {
    yield* built;
    const outcome = yield* confirmedRemove;

    expect(outcome).toStrictEqual({ kept: ["first"], removed: [], traced: true });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

/** @hime5 plover-todo.editing.test.undone-clear */
const undoneClear = Effect.gen(function* clear() {
  const page = yield* openPage("/");
  yield* promised(() => page.click("#clear"));
  yield* promised(() => page.getByRole("status").getByRole("button", { name: "Undo" }).click());
  yield* Effect.sleep(UNDO_WINDOW);
  const undone = yield* itemsOf(page);
  yield* promised(() => page.click("#clear"));
  yield* promised(() => page.locator("#todos").waitFor({ state: "detached" }));
  const cleared = yield* itemsOf(page);
  return { undone, cleared };
});

test("a destructive command behind an undo notice runs only once its window passes without Undo", () =>
  Effect.gen(function* run() {
    yield* built;
    const outcome = yield* undoneClear;

    expect(outcome).toStrictEqual({ undone: ["first"], cleared: [] });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

const pathOf = (page: Page): string => new URL(page.url()).pathname;

/** @hime5 plover-todo.editing.test.guarded-leave */
const guardedLeave = Effect.gen(function* leave() {
  const page = yield* openPage("/");
  yield* promised(() => page.fill(TITLE, "draft"));
  yield* promised(() => page.click("#about"));
  yield* dialogButton(page, "Cancel");
  yield* promised(() => page.locator(DIALOG).waitFor({ state: "detached" }));
  const stayed = pathOf(page);
  yield* promised(() => page.click("#about"));
  yield* dialogButton(page, "Leave");
  yield* promised(() => page.locator("#home").waitFor());
  return { stayed, left: pathOf(page) };
});

test("a form with unsaved input asks before the page leaves", () =>
  Effect.gen(function* run() {
    yield* built;
    const outcome = yield* guardedLeave;

    expect(outcome).toStrictEqual({ stayed: "/", left: "/about" });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

const failing =
  (record: (header: string) => number) =>
  (route: Route): Promise<void> => {
    record(route.request().headers()["traceparent"] ?? "");
    return route.fulfill({ status: FAILED, body: "down" });
  };

const traceIdIn = (header: string): string =>
  pipe(
    header,
    Str.split("-"),
    Arr.get(TRACE_ID_PART),
    Option.getOrElse(() => Str.empty),
  );

/** @hime5 plover-todo.editing.test.failed-trace */
const failedTrace = Effect.gen(function* failed() {
  const page = yield* openPage("/about");
  const sent: string[] = [];
  yield* promised(() =>
    page.route(
      LIST_CALL,
      failing((header) => sent.push(header)),
    ),
  );
  yield* promised(() => page.click("#home"));
  const code = page.locator('[data-slot="failed-trace"] code');
  yield* promised(() => code.waitFor());
  const shown = yield* promised(() => code.textContent()).pipe(Effect.map((text) => text ?? ""));
  return {
    shaped: TRACE_ID.test(shown),
    carried: pipe(sent, Arr.map(traceIdIn), Arr.contains(shown)),
  };
});

test("a page whose query fails shows the trace id that its request carried to the Worker", () =>
  Effect.gen(function* run() {
    yield* built;
    const outcome = yield* failedTrace;

    expect(outcome).toStrictEqual({ shaped: true, carried: true });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

/** @hime5 plover-todo.editing.test.toast */
const TOAST = "[data-slot=toast-root]";

/** @hime5 plover-todo.editing.test.field-error */
const FIELD_ERROR = '[data-slot="field-error"]';

/** @hime5 plover-todo.editing.test.too-long */
const TOO_LONG = 121;

/** @hime5 plover-todo.editing.test.trace-id-in */
const TRACE_ID_IN = /[0-9a-f]{32}$/u;

const textIn = (page: Page, selector: string): Effect.Effect<string> =>
  promised(() => page.locator(selector).textContent()).pipe(Effect.map((text) => text ?? ""));

const toastsOf = (page: Page): Effect.Effect<readonly string[]> =>
  promised(() => page.locator("[data-slot=toast-title]").allTextContents());

const titleIn = (page: Page): Effect.Effect<string> =>
  promised(() => page.locator(TITLE).inputValue());

const sendTitle = (page: Page, title: string): Effect.Effect<void> =>
  promised(() => page.fill(TITLE, title)).pipe(Effect.andThen(promised(() => page.click(SUBMIT))));

const refusedIn = Effect.fn(function* refusedInPage(page: Page) {
  yield* sendTitle(page, Str.repeat(TOO_LONG)("a"));
  yield* promised(() => page.locator(`${TITLE}[aria-invalid="true"]`).waitFor());
  return { error: yield* textIn(page, FIELD_ERROR), told: yield* toastsOf(page) };
});

const failedIn = Effect.fn(function* failedInPage(page: Page) {
  const fail = failing((header) => header.length);
  yield* promised(() => page.route(ADD_CALL, fail));
  yield* sendTitle(page, "lost");
  yield* promised(() => page.locator(TOAST).waitFor());
  const description = yield* textIn(page, "[data-slot=toast-description]");
  return {
    told: yield* toastsOf(page),
    referred: TRACE_ID_IN.test(description),
    items: yield* itemsOf(page),
    title: yield* titleIn(page),
  };
});

const addedIn = Effect.fn(function* addedInPage(page: Page) {
  const added = page.locator(TOAST).filter({ hasText: messages.text("added") });
  yield* promised(() => page.locator("[data-slot=toast-close]").click());
  yield* promised(() => page.unroute(ADD_CALL));
  yield* promised(() => page.click(SUBMIT));
  yield* promised(() => added.waitFor());
  return {
    told: yield* toastsOf(page),
    items: yield* itemsOf(page),
    title: yield* titleIn(page),
  };
});

/** @hime5 plover-todo.editing.test.told */
const told = Effect.gen(function* notices() {
  const page = yield* openPage("/");
  return {
    refused: yield* refusedIn(page),
    failed: yield* failedIn(page),
    added: yield* addedIn(page),
  };
});

test("a form refuses what its command refuses, and each run of the command tells the person once how it ended", () =>
  Effect.gen(function* run() {
    yield* built;
    const outcome = yield* told;

    expect(outcome).toStrictEqual({
      refused: { error: "Use at most 120 characters. You have entered 121.", told: [] },
      failed: {
        told: ["This could not be finished"],
        referred: true,
        items: ["first"],
        title: "lost",
      },
      added: { told: ["Todo added"], items: ["first", "lost"], title: "" },
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
