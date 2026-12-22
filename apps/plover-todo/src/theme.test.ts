import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import type { palettesFromSeed } from "@r_masseater/plover/theme";
import { Effect } from "effect";
import type { Browser } from "playwright-core";
import { expect, test } from "vite-plus/test";

import { theme } from "./theme.ts";

type Mode = keyof ReturnType<typeof palettesFromSeed>;

const { built, withMiniflare, withBrowser } = ploverTodo;

/** @hime5 plover-todo.theme.test.painted */
type Painted = Readonly<{
  page: string;
  themed: string;
  parts: number;
  classed: number;
  buttons: readonly string[];
}>;

/** @hime5 plover-todo.theme.test.nothing */
const NOTHING = 0;

const READ = (): Painted => {
  const root = document.documentElement;
  root.style.outlineColor = "var(--ds-bg)";
  const themed = getComputedStyle(root).outlineColor;
  root.style.removeProperty("outline-color");
  const buttons = Array.from(
    document.querySelectorAll('[data-slot="button"]'),
    (button) => getComputedStyle(button).backgroundColor,
  );
  return {
    page: getComputedStyle(document.documentElement).backgroundColor,
    themed,
    parts: document.querySelectorAll("[data-slot]").length,
    classed: document.querySelectorAll("body [class]").length,
    buttons,
  };
};

const paintedIn = (browser: Browser, url: URL, colorScheme: Mode): Effect.Effect<Painted> =>
  Effect.gen(function* paint() {
    const page = yield* Effect.promise(() => browser.newPage({ colorScheme }));
    yield* Effect.promise(() => page.goto(url.href, { waitUntil: "networkidle" }));
    const painted = yield* Effect.promise(() => page.evaluate(READ));
    yield* Effect.promise(() => page.close());
    return painted;
  });

test("the page is painted only with the parts and the theme plover generates, in light and in dark", () =>
  Effect.gen(function* painted() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const url = yield* Effect.promise(() => miniflare.ready);
    const browser = yield* withBrowser;
    const light = yield* paintedIn(browser, url, "light");
    const dark = yield* paintedIn(browser, url, "dark");

    expect(theme.colorScheme).toBe("light dark");
    expect({
      light: { follows: light.page === light.themed, classed: light.classed },
      dark: { follows: dark.page === dark.themed, classed: dark.classed },
      switched: light.page !== dark.page,
    }).toStrictEqual({
      light: { follows: true, classed: 0 },
      dark: { follows: true, classed: 0 },
      switched: true,
    });
    expect({
      parts: light.parts > NOTHING,
      buttons: light.buttons.length > NOTHING && !light.buttons.includes(""),
    }).toStrictEqual({ parts: true, buttons: true });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
