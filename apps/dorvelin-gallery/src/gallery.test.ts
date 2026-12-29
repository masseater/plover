import { layer } from "@effect/vitest";
import {
  Array as Arr,
  Context,
  Effect,
  Function,
  Layer,
  Match,
  MutableRef,
  Number as Num,
  Option,
  Record as Rec,
  Schedule,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { Scope } from "effect";
import { chromium } from "playwright-core";
import type { BrowserContext, Locator, Page } from "playwright-core";
import { build } from "vite-plus";
import { expect } from "vite-plus/test";

import { ASKS, OPENED, REFUSED, TYPED, UNASKED } from "./asks.test.fixture.ts";
import type { AskedStep } from "./asks.test.fixture.ts";
import { SCENES } from "./gallery/index.ts";
import { PRESSES, PULLS } from "./gestures.test.fixture.ts";
import type { Pull } from "./gestures.test.fixture.ts";
import { STORIES } from "./stories.test.fixture.ts";
import type { StoryStep } from "./stories.test.fixture.ts";
import { WALKS } from "./walks.test.fixture.ts";

/** @hime5 dorvelin-gallery.root */
const ROOT = new URL("../", import.meta.url).pathname;

/** @hime5 dorvelin-gallery.origin */
const ORIGIN = "http://gallery.test";

/** @hime5 dorvelin-gallery.kinds */
const KINDS = { html: "text/html", js: "text/javascript" } as const;

/** @hime5 dorvelin-gallery.output */
const Output = Schema.Struct({
  fileName: Schema.String,
  code: Schema.optional(Schema.String),
  source: Schema.optional(Schema.String),
});

/** @hime5 dorvelin-gallery.decode-built */
const decodeBuilt = Schema.decodeUnknownEffect(Schema.Struct({ output: Schema.Array(Output) }));

/** @hime5 dorvelin-gallery.bundled */
const bundled = pipe(
  Effect.promise(() => build({ root: ROOT, logLevel: "error", build: { write: false } })),
  Effect.flatMap(decodeBuilt),
  Effect.map(({ output }) => output),
  Effect.orDie,
);

/** @hime5 dorvelin-gallery.launched */
const launched = Effect.acquireRelease(
  Effect.promise(() => chromium.launch({ channel: "chrome" })),
  (browser) => Effect.promise(() => browser.close()),
).pipe(Effect.flatMap((browser) => Effect.promise(() => browser.newContext())));

class StageBrowser extends Context.Service<
  StageBrowser,
  { readonly browser: BrowserContext; readonly files: readonly (typeof Output.Type)[] }
>()("dorvelin-gallery/gallery.test/StageBrowser") {}

/**
 * @hime5 dorvelin-gallery.layer
 */
const stageBrowser = Layer.effect(
  StageBrowser,
  pipe(
    Effect.all([launched, bundled], { concurrency: "unbounded" }),
    Effect.map(([browser, files]) => StageBrowser.of({ browser, files })),
  ),
);

/** @hime5 dorvelin-gallery.args */
const Args = pipe(Schema.Array(Schema.Unknown), Schema.fromJsonString);

const told = (page: Page, name: string, args: readonly unknown[] = []): Effect.Effect<unknown> =>
  pipe(
    Schema.encodeEffect(Args)(args),
    Effect.flatMap((json) => Effect.promise(() => page.evaluate(`stage.${name}(...${json})`))),
    Effect.orDie,
  );

const served = (
  files: readonly (typeof Output.Type)[],
  url: string,
): Readonly<{ status: number; contentType?: string; body?: string }> => {
  const { pathname } = new URL(url);
  const asset = pipe(
    files,
    Arr.findFirst(({ fileName }) => pathname === `/${fileName}`),
    Option.map(({ code = "" }) => ({ status: 200, contentType: KINDS.js, body: code })),
  );
  const page = pipe(
    files,
    Arr.findFirst(({ fileName }) => fileName === "index.html"),
    Option.map(({ source = "" }) => ({ status: 200, contentType: KINDS.html, body: source })),
    Option.filter(() => pathname === "/"),
  );
  return pipe(
    asset,
    Option.orElse(() => page),
    Option.getOrElse(() => ({ status: 404 })),
  );
};

const staged = (
  scene: string,
  hears: (line: string) => void = Function.constVoid,
): Effect.Effect<Page, never, StageBrowser | Scope.Scope> =>
  Effect.gen(function* stage() {
    const { browser, files } = yield* StageBrowser;
    const page = yield* Effect.acquireRelease(
      Effect.promise(() => browser.newPage()),
      (opened) => Effect.promise(() => opened.close()),
    );
    page.on("console", (line) => {
      if (!pipe(line.text(), Str.startsWith("[DOM]"))) {
        hears(line.text());
      }
    });
    yield* Effect.promise(() =>
      page.route(`${ORIGIN}/**`, (route) => route.fulfill(served(files, route.request().url()))),
    );
    yield* Effect.promise(() => page.goto(`${ORIGIN}/?scene=${scene}`));
    yield* Effect.promise(() => page.locator(`html[data-scene=${scene}]`).waitFor());
    return page;
  });

/** @hime5 dorvelin-gallery.report */
const Report = Schema.Struct({ outcome: Schema.String, reason: Schema.optional(Schema.String) });

/** @hime5 dorvelin-gallery.acted */
const Acted = Schema.Struct({ ok: Schema.Boolean, steps: Schema.Array(Report) });

/** @hime5 dorvelin-gallery.option */
const Choice = Schema.Struct({ value: Schema.String });

/** @hime5 dorvelin-gallery.view */
const View = Schema.Struct({
  options: pipe(Schema.Array(Choice), Schema.optional),
  ref: Schema.String,
  kind: Schema.String,
  name: Schema.String,
  value: Schema.optional(Schema.Unknown),
  error: Schema.optional(Schema.String),
  actions: Schema.Array(Schema.String),
});

/** @hime5 dorvelin-gallery.listed */
const Listed = Schema.Struct({
  parts: Schema.Array(View),
  options: pipe(Schema.Array(Choice), Schema.optional),
  reason: Schema.optional(Schema.String),
});

/** @hime5 dorvelin-gallery.decode-acted */
const decodeActed = Schema.decodeUnknownEffect(Schema.Tuple([Acted]));

/** @hime5 dorvelin-gallery.decode-listed */
const decodeListed = Schema.decodeUnknownEffect(Schema.Tuple([Listed]));

const acted = (page: Page, steps: readonly AskedStep[]): Effect.Effect<typeof Acted.Type> =>
  pipe(
    told(page, "call", ["screen_act", { steps }]),
    Effect.flatMap(decodeActed),
    Effect.map(([result]) => result),
    Effect.orDie,
  );

const searched = (
  page: Page,
  input: Readonly<Record<string, unknown>>,
  tool: "screen_list" | "screen_search" = "screen_search",
): Effect.Effect<typeof Listed.Type> =>
  pipe(
    told(page, "call", [tool, input]),
    Effect.flatMap(decodeListed),
    Effect.map(([result]) => result),
    Effect.orDie,
  );

const listed = (page: Page): Effect.Effect<typeof Listed.Type> => searched(page, {}, "screen_list");

/** @hime5 dorvelin-gallery.patience */
const PATIENCE = { times: 80, schedule: Schedule.spaced("25 millis") } as const;

const reaches = (page: Page, step: AskedStep): Effect.Effect<typeof Acted.Type> =>
  pipe(
    acted(page, [step]),
    Effect.repeat({ until: ({ ok }) => ok, ...PATIENCE }),
    Effect.andThen(acted(page, [step])),
  );

/** @hime5 dorvelin-gallery.redrawn */
const REDRAWN = "new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)))";

const pressedOne = (page: Page, key: string): Effect.Effect<void> =>
  pipe(
    Effect.promise(() => page.keyboard.press(key)),
    Effect.andThen(Effect.promise(() => page.evaluate(REDRAWN))),
    Effect.asVoid,
  );

const pressed = (page: Page, keys: readonly string[]): Effect.Effect<void> =>
  Effect.forEach(keys, (key) => pressedOne(page, key), { discard: true, concurrency: 1 });

/** @hime5 dorvelin-gallery.decode-lines */
const decodeLines = Schema.decodeUnknownEffect(Schema.Array(Schema.String));

const lines = (page: Page, name: string): Effect.Effect<readonly string[]> =>
  pipe(told(page, name), Effect.flatMap(decodeLines), Effect.orDie);

/** @hime5 dorvelin-gallery.agent.test-options */
const TOGETHER = { concurrent: true, timeout: 60_000 };

/** @hime5 dorvelin-gallery.agent.offers-tools */
const offersTools = Effect.gen(function* offersTools() {
  const page = yield* staged("select");
  const tools = yield* lines(page, "tools");

  expect(tools).toStrictEqual(["screen_list true", "screen_search true", "screen_act false"]);
});

/** @hime5 dorvelin-gallery.agent.hides-marked */
const hidesMarked = Effect.gen(function* hidesMarked() {
  const page = yield* staged("marked");
  const { parts } = yield* listed(page);
  const shown = pipe(
    parts,
    Arr.map(({ name, value = "none" }) => [name, value]),
  );
  const { steps } = yield* acted(page, [{ part: "Internal note", value: "x" }]);

  expect([shown, steps]).toMatchObject([
    [
      ["Access key", "[redacted]"],
      ["Remove all", "none"],
      ["Star", false],
    ],
    [{ outcome: "not-found" }],
  ]);
});

/** @hime5 dorvelin-gallery.agent.keeps-secrets */
const keepsSecrets = Effect.gen(function* keepsSecrets() {
  const page = yield* staged("password");
  const written = yield* acted(page, [{ part: "Password", value: TYPED }]);
  const checked = yield* acted(page, [{ part: "Password", expect: TYPED }]);
  const { parts } = yield* listed(page);

  expect([written.ok, checked.steps, parts]).toMatchObject([
    true,
    [{ outcome: "unmatched", reason: "the value is secret" }],
    [{ kind: "password-input", value: "[redacted]" }],
  ]);
});

/** @hime5 dorvelin-gallery.agent.waits-for-person */
const waitsForPerson = Effect.gen(function* waitsForPerson() {
  const page = yield* staged("marked");
  const declined = yield* acted(page, [{ part: "Remove all" }]);
  const before = yield* Effect.promise(() => page.locator("output").textContent());
  yield* told(page, "answers", [true]);
  const confirmed = yield* acted(page, [{ part: "Remove all" }]);
  const after = yield* Effect.promise(() => page.locator("output").textContent());

  expect([declined.steps, before, confirmed.ok, after]).toMatchObject([
    [{ outcome: "needs-person", reason: "This cannot be undone" }],
    "",
    true,
    "removed",
  ]);
});

/** @hime5 dorvelin-gallery.agent.menus */
const MENUS = ["markedMenu", "markedMenuWhileOpen"] as const;

/** @hime5 dorvelin-gallery.agent.asks-for-items */
const asksForItems = Effect.forEach(
  MENUS,
  (scene) =>
    Effect.gen(function* asksForItem() {
      const page = yield* staged(scene);
      const free = yield* acted(page, [{ part: "File", action: "pick", value: "Copy" }]);
      const declined = yield* acted(page, [{ part: "File", action: "pick", value: "Remove" }]);
      const kept = yield* Effect.promise(() => page.locator("output").textContent());
      const closed = yield* acted(page, [{ part: "File", expect: false }]);
      yield* told(page, "answers", [true]);
      const confirmed = yield* acted(page, [{ part: "File", action: "pick", value: "Remove" }]);
      const picked = yield* Effect.promise(() => page.locator("output").textContent());

      expect([free.ok, declined.steps, kept, closed.ok, confirmed.ok, picked]).toMatchObject([
        true,
        [{ outcome: "needs-person", reason: "This deletes the file" }],
        "copy",
        true,
        true,
        "remove",
      ]);
    }),
  { concurrency: 1, discard: true },
);

/** @hime5 dorvelin-gallery.agent.hides-items */
const hidesItems = Effect.forEach(
  MENUS,
  (scene) =>
    Effect.gen(function* hidesItem() {
      const page = yield* staged(scene);
      const guessed = yield* acted(page, [{ part: "File", action: "pick", value: "audit" }]);
      const { parts } = yield* listed(page);
      const named = pipe(
        parts,
        Arr.flatMap(({ options: shown = [] }) => shown),
        Arr.map(({ value }) => value),
      );
      yield* acted(page, [{ part: "File", action: "set", value: true }]);
      const { options } = yield* searched(page, { part: "File" });

      expect([guessed.steps, options]).toMatchObject([
        [{ outcome: "invalid", reason: "no option audit" }],
        [{ value: "copy" }, { value: "remove" }],
      ]);
      expect(named).not.toContain("audit");
    }),
  { concurrency: 1, discard: true },
);

/** @hime5 dorvelin-gallery.agent.keeps-hidden-choices */
const keepsHiddenChoices = Effect.gen(function* keepsHiddenChoices() {
  const page = yield* staged("markedList");
  const { parts } = yield* listed(page);
  const { steps } = yield* acted(page, [{ part: "Steps", value: ["copy"] }]);

  expect([parts, steps]).toMatchObject([[{ value: ["[redacted]"] }], [{ outcome: "denied" }]]);
});

/** @hime5 dorvelin-gallery.agent.searches-without-opening */
const searchesWithoutOpening = Effect.gen(function* searchesWithoutOpening() {
  const page = yield* staged("enclosed");
  const { parts, reason } = yield* searched(page, { part: "Settings > Wi-Fi" });
  const still = yield* acted(page, [{ part: "Pages", expect: "general" }]);

  expect([parts, reason, still.ok]).toStrictEqual([
    [],
    expect.stringContaining("open it with screen_act"),
    true,
  ]);
});

/** @hime5 dorvelin-gallery.agent.reports-refusal */
const reportsRefusal = Effect.gen(function* reportsRefusal() {
  const page = yield* staged("marked");
  const { ok, steps } = yield* acted(page, [{ part: "Star", value: true }, { part: "Remove all" }]);

  expect([ok, steps]).toMatchObject([false, [{ outcome: "unchanged" }]]);
});

/** @hime5 dorvelin-gallery.agent.obeys-permission */
const obeysPermission = Effect.gen(function* obeysPermission() {
  const page = yield* staged("calendar");
  const { steps } = yield* acted(page, [
    { part: "calendar-1", action: "month", value: "2027-01-01" },
  ]);

  expect(steps).toMatchObject([{ outcome: "denied" }]);
});

/** @hime5 dorvelin-gallery.agent.opens-doors */
const opensDoors = Effect.gen(function* opensDoors() {
  const page = yield* staged("enclosed");
  const missing = yield* acted(page, [{ part: "Bluetooth", value: true }]);
  const before = yield* acted(page, [{ part: "Pages", expect: "general" }]);
  const found = yield* acted(page, [{ part: "Settings > Wi-Fi", value: true, expect: true }]);

  expect([missing.steps, before.ok, found.ok]).toMatchObject([
    [{ outcome: "not-found" }],
    true,
    true,
  ]);
});

/** @hime5 dorvelin-gallery.agent.checks-midway */
const checksMidway = Effect.gen(function* checksMidway() {
  const page = yield* staged("checkboxGroup");
  const { steps } = yield* acted(page, [
    { part: "Monday", value: true },
    { part: "Open days", expect: ["mon"] },
    { part: "Open days", expect: ["tue"] },
    { part: "Tuesday", value: true },
  ]);

  expect(
    pipe(
      steps,
      Arr.map(({ outcome }) => outcome),
    ),
  ).toStrictEqual(["done", "matched", "unmatched"]);
});

/** @hime5 dorvelin-gallery.agent.searches-options */
const searchesOptions = Effect.gen(function* searchesOptions() {
  const page = yield* staged("select");
  const { options } = yield* searched(page, { part: "Fruit", text: "pe" });
  const disabled = yield* acted(page, [{ part: "Fruit", value: ["plum"] }]);
  const unknown = yield* acted(page, [{ part: "Fruit", value: ["mango"] }]);

  expect([options, disabled.steps, unknown.steps]).toMatchObject([
    [{ value: "pear" }],
    [{ outcome: "invalid" }],
    [{ outcome: "invalid" }],
  ]);
});

/** @hime5 dorvelin-gallery.agent.reads-error */
const readsError = Effect.gen(function* readsError() {
  const page = yield* staged("refusedBoxes");
  const { parts } = yield* searched(page, { part: "Open days" });

  expect(parts).toMatchObject([{ kind: "checkbox-group", error: "Pick two days" }]);
});

/** @hime5 dorvelin-gallery.agent.tells-who */
const tellsWho = Effect.gen(function* tellsWho() {
  const page = yield* staged("checkbox");
  yield* Effect.promise(() => page.locator("button").focus());
  yield* pressed(page, ["Space"]);
  yield* reaches(page, { part: "Terms", expect: true });
  yield* acted(page, [{ part: "Terms", value: false }]);
  const heard = yield* lines(page, "heard");

  expect(heard).toStrictEqual(["person checkbox Toggled", "agent checkbox Toggled"]);
});

/** @hime5 dorvelin-gallery.agent.confirms-anywhere */
const confirmsAnywhere = Effect.gen(function* confirmsAnywhere() {
  const page = yield* staged("notices");
  yield* Effect.promise(() => page.locator("button", { hasText: "Remove" }).first().click());
  yield* Effect.promise(() => page.getByRole("alertdialog").waitFor());
  const alone = yield* acted(page, [{ part: "Remove the note?", value: true }]);
  yield* told(page, "answers", [true]);
  yield* acted(page, [{ part: "Remove the note?", value: true }]);
  yield* Effect.promise(() => page.getByText("remove true").waitFor());

  expect(alone.steps).toMatchObject([{ outcome: "needs-person", reason: "Remove the note?" }]);
});

/** @hime5 dorvelin-gallery.agent.follows-toasts */
const followsToasts = Effect.gen(function* followsToasts() {
  const page = yield* staged("notices");
  yield* Effect.promise(() => page.getByText("Save", { exact: true }).click());
  yield* Effect.promise(() => page.getByText("Saving", { exact: true }).waitFor());
  yield* Effect.promise(() => page.getByText("Saved", { exact: true }).waitFor());
  const undone = yield* acted(page, [{ part: "Notifications", action: "press", value: "save" }]);
  yield* Effect.promise(() => page.getByText("undone").waitFor());

  expect(undone.ok).toBe(true);
});

/** @hime5 dorvelin-gallery.agent.laws */
const LAWS = {
  "offers its tools over WebMCP": offersTools,
  "leaves out hidden parts": hidesMarked,
  "never reads a secret back": keepsSecrets,
  "waits for a person where the app asks for one": waitsForPerson,
  "asks a person before an item marked for it, in an open or a closed menu": asksForItems,
  "neither lists nor picks a hidden item": hidesItems,
  "does not drop a hidden choice": keepsHiddenChoices,
  "searches the screen without opening anything": searchesWithoutOpening,
  "says that a value did not change and stops": reportsRefusal,
  "obeys the permissions of the app": obeysPermission,
  "opens tabs and dialogs to reach a part by name": opensDoors,
  "checks values between steps": checksMidway,
  "searches options and rejects closed ones": searchesOptions,
  "reads the error of a group from its boxes": readsError,
  "tells a person from an agent in the records": tellsWho,
  "answers a destructive question only with a person": confirmsAnywhere,
  "follows a toast through its promise": followsToasts,
} as const;

const shows = (page: Page, selector: string): Effect.Effect<void> =>
  Effect.promise(() => page.locator(selector).first().waitFor());

/** @hime5 dorvelin-gallery.corners */
const Corners = Schema.Struct({
  left: Schema.Finite,
  top: Schema.Finite,
  right: Schema.Finite,
  bottom: Schema.Finite,
});

/** @hime5 dorvelin-gallery.decode-corners */
const decodeCorners = Schema.decodeUnknownEffect(Corners);

/** @hime5 dorvelin-gallery.halfway */
const HALF = 0.5;

const centreOf = (held: Locator): Effect.Effect<{ readonly x: number; readonly y: number }> =>
  pipe(
    Effect.promise(() =>
      held.evaluate((element): unknown => element.getBoundingClientRect().toJSON()),
    ),
    Effect.flatMap(decodeCorners),
    Effect.map(({ left, top, right, bottom }) => ({
      x: Num.sum(left, right) * HALF,
      y: Num.sum(top, bottom) * HALF,
    })),
    Effect.orDie,
  );

/** @hime5 dorvelin-gallery.no-rest */
const NO_REST = 0;

const pulled = (
  page: Page,
  { from, dx, dy, turned = false, rests = NO_REST }: Pull,
): Effect.Effect<void> =>
  Effect.gen(function* pulling() {
    const { mouse } = page;
    const held = page.locator(from).first();
    yield* Effect.promise(() => held.hover());
    const { x, y } = yield* centreOf(held);
    if (turned) {
      yield* Effect.promise(() => mouse.wheel(-dx, -dy));
      return;
    }
    yield* Effect.promise(() => mouse.down());
    yield* Effect.promise(() => mouse.move(x + dx, y + dy, { steps: 4 }));
    yield* Effect.promise(() => mouse.up()).pipe(Effect.delay(rests));
  });

/** @hime5 dorvelin-gallery.stories.place */
interface Place {
  readonly x: number;
  readonly y: number;
}

/** @hime5 dorvelin-gallery.stories.in-turn */
const IN_TURN = { concurrency: 1, discard: true } as const;

/** @hime5 dorvelin-gallery.stories.corner */
const CORNER: Place = { x: 0, y: 0 };

const atCorner = (): Place => CORNER;

const kept = (from: Place, act: () => Promise<unknown>): Effect.Effect<Place> =>
  Effect.as(Effect.promise(act), from);

const pointed = (target: Locator): Effect.Effect<Place> =>
  pipe(
    Effect.promise(() => target.hover()),
    Effect.andThen(centreOf(target)),
  );

const played = (page: Page, from: Place, step: StoryStep): Effect.Effect<Place> => {
  const first = (at: string): Locator => page.locator(at).first();
  return pipe(
    Match.value(step),
    Match.discriminatorsExhaustive("does")({
      click: ({ at }) => kept(from, () => first(at).click()),
      focus: ({ at }) => kept(from, () => first(at).focus()),
      hover: ({ at }) => pointed(first(at)),
      press: ({ key }) => Effect.as(pressedOne(page, key), from),
      down: () => kept(from, () => page.mouse.down()),
      up: () => kept(from, () => page.mouse.up()),
      fire: ({ at, event, init }) => kept(from, () => first(at).dispatchEvent(event, init)),
      wait: ({ millis }) => Effect.as(Effect.sleep(millis), from),
      move: ({ dx, dy }) => {
        const to = { x: from.x + dx, y: from.y + dy };
        return kept(to, () => page.mouse.move(to.x, to.y, { steps: 4 }));
      },
    }),
  );
};

/** @hime5 dorvelin-gallery.stories.still-for */
const STILL_FOR = "900 millis";

const staysStill = (page: Page, selector: string): Effect.Effect<void> => {
  const drawn = Effect.promise(() => page.locator(selector).first().innerHTML());
  return Effect.gen(function* watched() {
    const before = yield* drawn;
    yield* Effect.sleep(STILL_FOR);
    const after = yield* drawn;

    expect(after).toBe(before);
  });
};

const passes = (
  scene: string,
  steps: readonly AskedStep[],
): Effect.Effect<void, never, StageBrowser | Scope.Scope> =>
  Effect.gen(function* draws() {
    const logged = MutableRef.make<readonly string[]>([]);
    const page = yield* staged(scene, (line) => {
      MutableRef.update(logged, Arr.append(line));
    });
    const { ok } = yield* acted(page, steps);
    yield* Effect.sleep("60 millis");

    const broken = yield* lines(page, "violations");

    expect([ok, broken, MutableRef.get(logged)]).toStrictEqual([true, [], []]);
  });

layer(stageBrowser, { excludeTestServices: true, timeout: TOGETHER.timeout })("gallery", (it) => {
  it.effect.each(Rec.keys(SCENES))("%s passes WCAG 2.2 AA", (scene) => passes(scene, []), TOGETHER);

  it.effect.each(OPENED)(
    "%s passes WCAG 2.2 AA while it is open",
    ([scene, part, action]) => passes(scene, [{ part, action, value: true }]),
    TOGETHER,
  );

  it.effect.each(Rec.toEntries(WALKS))(
    "%s works by keyboard",
    ([scene, { focus, keys, ...reached }]) =>
      Effect.gen(function* walks() {
        const page = yield* staged(scene);
        yield* Effect.promise(() => page.locator(focus).first().focus());
        yield* pressed(page, keys);
        const result = yield* reaches(page, reached);

        expect(result).toMatchObject({ ok: true });
      }),
    TOGETHER,
  );

  it.effect.each(Rec.toEntries(ASKS))(
    "%s works through the agent",
    ([scene, steps]) =>
      Effect.gen(function* operates() {
        const page = yield* staged(scene);
        const result = yield* acted(page, steps);

        expect(result).toMatchObject({ ok: true });
      }),
    TOGETHER,
  );

  it.effect("every part is asked through the agent, and every behavior is tried", () =>
    Effect.sync(() => {
      const asked = [...Rec.keys(ASKS), ...UNASKED, ...Rec.keys(PULLS), ...Rec.keys(PRESSES)];

      expect(pipe(Rec.keys(SCENES), Arr.difference(asked))).toStrictEqual([]);
    }),
  );
});

/** @hime5 dorvelin-gallery.one-by-one */
const ONE_BY_ONE = { concurrency: 1 } as const;

layer(stageBrowser, { excludeTestServices: true, timeout: TOGETHER.timeout })("refusals", (it) => {
  it.effect.each(Rec.toEntries(REFUSED))(
    "%s refuses what a person could not do",
    ([scene, asks]) =>
      Effect.gen(function* refuses() {
        const page = yield* staged(scene);
        const { length } = asks;
        const reports = yield* Effect.forEach(asks, (ask) => acted(page, [ask]), ONE_BY_ONE);
        const outcomes = pipe(
          reports,
          Arr.flatMap(({ steps }) => steps),
          Arr.map(({ outcome }) => outcome),
        );

        expect(outcomes).toStrictEqual(Arr.makeBy(length, () => "invalid"));
      }),
    TOGETHER,
  );
});

layer(stageBrowser, { excludeTestServices: true, timeout: TOGETHER.timeout })("gestures", (it) => {
  it.effect.each(Rec.toEntries(PULLS))(
    "%s follows the pointer",
    ([scene, pull]) =>
      Effect.gen(function* pulls() {
        const page = yield* staged(scene);
        yield* pulled(page, pull);

        yield* shows(page, pull.shows);
      }),
    TOGETHER,
  );

  it.effect.each(Rec.toEntries(PRESSES))(
    "%s follows the keyboard",
    ([scene, press]) =>
      Effect.gen(function* presses() {
        const page = yield* staged(scene);
        yield* Effect.promise(() => page.locator(press.focus).first().focus());
        yield* pressed(page, press.keys);

        yield* shows(page, press.shows);
      }),
    TOGETHER,
  );

  it.effect.each(Rec.toEntries(STORIES))(
    "%s",
    ([, { scene, steps = [], asks = [], outcomes = [], shows: shown = "main", still = [] }]) =>
      Effect.gen(function* tells() {
        const page = yield* staged(scene);
        yield* Effect.reduce(steps, atCorner, (from, step) => played(page, from, step));
        yield* Effect.promise(() => page.evaluate(REDRAWN));
        const result = yield* acted(page, asks);
        const reported = pipe(
          result.steps,
          Arr.map(({ outcome }) => outcome),
        );

        expect(reported).toStrictEqual(outcomes);

        yield* shows(page, shown);
        yield* Effect.forEach(still, (selector) => staysStill(page, selector), IN_TURN);
      }),
    TOGETHER,
  );

  it.effect.each(Rec.toEntries(LAWS))("the agent %s", ([, law]) => law, TOGETHER);
});
