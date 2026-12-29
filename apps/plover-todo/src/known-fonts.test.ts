import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Array as Arr, Effect, String as Str, pipe } from "effect";
import type { Page } from "playwright-core";
import { expect, test } from "vite-plus/test";

import { theme } from "./theme.ts";

const { built, withMiniflare, withBrowser } = ploverTodo;

/** @hime5 plover-todo.known-fonts.test.paths */
const PATHS = ["/", "/about", "/parts"] as const;

/** @hime5 plover-todo.known-fonts.test.unknown */
const UNKNOWN = "龍";

/** @hime5 plover-todo.known-fonts.test.typed */
const TYPED = `${UNKNOWN} Todo`;

/** @hime5 plover-todo.known-fonts.test.item */
const ITEM = "#todos li span";

const isUnknown = (font: string): boolean => !Str.includes("-known-")(font);

const promised = <Value>(run: () => Promise<Value>): Effect.Effect<Value> => Effect.promise(run);

const requestedFonts = (page: Page): Effect.Effect<() => readonly string[]> =>
  Effect.sync(() => {
    const urls: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "font") {
        urls.push(request.url());
      }
    });
    return () => [...urls];
  });

const drawnWith = (page: Page, selector: string): Effect.Effect<readonly string[]> =>
  Effect.gen(function* drawn() {
    const session = yield* promised(() => page.context().newCDPSession(page));
    yield* promised(() => session.send("DOM.enable"));
    yield* promised(() => session.send("CSS.enable"));
    const { root } = yield* promised(() => session.send("DOM.getDocument"));
    const { nodeId } = yield* promised(() =>
      session.send("DOM.querySelector", { nodeId: root.nodeId, selector }),
    );
    const { fonts } = yield* promised(() =>
      session.send("CSS.getPlatformFontsForNode", { nodeId }),
    );
    return pipe(
      fonts,
      Arr.map(({ familyName, isCustomFont }) => `${familyName} ${isCustomFont.toString()}`),
      Arr.dedupe,
    );
  });

const added = (page: Page): Effect.Effect<string | null> =>
  Effect.gen(function* submitted() {
    yield* promised(() => page.fill('input[name="title"]', TYPED));
    yield* promised(() => page.click('form button[type="submit"]'));
    const item = page.locator(ITEM).filter({ hasText: UNKNOWN });
    yield* promised(() => item.waitFor());
    yield* promised(() => page.waitForLoadState("networkidle"));
    yield* promised(() => page.evaluate(() => document.fonts.ready.then(() => true)));
    return yield* promised(() => item.textContent());
  });

/** @hime5 plover-todo.known-fonts.test.opened */
const opened = Effect.gen(function* running() {
  yield* built;
  const miniflare = yield* withMiniflare;
  const url = yield* promised(() => miniflare.ready);
  const browser = yield* withBrowser;
  return { browser, url };
});

test("a page loads only the fonts made of the characters known at build time", () =>
  Effect.gen(function* known() {
    const { browser, url } = yield* opened;
    const requests = yield* Effect.forEach(
      PATHS,
      (path) =>
        Effect.gen(function* open() {
          const page = yield* promised(() => browser.newPage());
          const fonts = yield* requestedFonts(page);
          yield* promised(() => page.goto(new URL(path, url).href, { waitUntil: "networkidle" }));
          return fonts();
        }),
      { concurrency: 1 },
    );

    expect(
      pipe(
        requests,
        Arr.map((fonts) => ({
          loaded: Arr.isReadonlyArrayNonEmpty(fonts),
          unknown: pipe(fonts, Arr.filter(isUnknown)),
          once: Arr.dedupe(fonts).length === fonts.length,
        })),
      ),
    ).toStrictEqual(
      pipe(
        PATHS,
        Arr.map(() => ({ loaded: true, unknown: [], once: true })),
      ),
    );
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

test("a character the build did not know loads one slice and is drawn in the same face", () =>
  Effect.gen(function* unknown() {
    const { browser, url } = yield* opened;
    const page = yield* promised(() => browser.newPage());
    const fonts = yield* requestedFonts(page);
    yield* promised(() => page.goto(url.href, { waitUntil: "networkidle" }));
    const text = yield* added(page);
    const drawn = yield* drawnWith(page, ITEM);
    const slices = pipe(fonts(), Arr.filter(isUnknown), Arr.length);

    expect(theme.fonts.body).toBe("noto-sans-jp");
    expect({ text, drawn, slices }).toStrictEqual({
      text: TYPED,
      drawn: ["Noto Sans JP true"],
      slices: 1,
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
