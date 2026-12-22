import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import type { palettesFromSeed } from "@r_masseater/plover/theme";
import { Effect, String as Str } from "effect";
import { FetchHttpClient, HttpClient } from "effect/http";
import type { Browser } from "playwright-core";
import { createServer } from "vite-plus";
import { expect, test } from "vite-plus/test";

import { theme } from "./theme.ts";

type Mode = keyof ReturnType<typeof palettesFromSeed>;

const { appRoot, built, withMiniflare, withBrowser } = ploverTodo;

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

/** @hime5 plover-todo.theme.test.linked-sheet */
const LINKED_SHEET = "/@id/__x00__virtual:plover/theme.css";

/** @hime5 plover-todo.theme.test.serving */
const serving = Effect.acquireRelease(
  Effect.promise(() =>
    createServer({ root: appRoot, logLevel: "silent", server: { port: 0 } }),
  ).pipe(Effect.tap((server) => Effect.promise(() => server.listen()))),
  (server) => Effect.promise(() => server.close()),
);

test("the development server answers the link to the theme with a style sheet", () =>
  Effect.gen(function* linked() {
    const { resolvedUrls } = yield* serving;
    const { local } = yield* Effect.fromNullishOr(resolvedUrls);
    const [origin] = local;
    const answer = yield* HttpClient.get(new URL(LINKED_SHEET, origin), {
      headers: { accept: "text/css" },
    });
    const sheet = yield* answer.text;

    expect({
      status: answer.status,
      type: answer.headers["content-type"],
      themed: Str.includes("--ds-font-body")(sheet),
    }).toStrictEqual({ status: 200, type: "text/css", themed: true });
  }).pipe(Effect.scoped, Effect.provide(FetchHttpClient.layer), Effect.runPromise));
