import { fileURLToPath } from "node:url";

import { tailRuntimeEnv, tailWorker } from "@r_masseater/workers-otel/vitest-otlp/workers";
import { Array as Arr, Effect, FileSystem, Path, Record as Rec, String as Str, pipe } from "effect";
import type { PlatformError, Scope } from "effect";
import { Miniflare } from "miniflare";
import type { MiniflareOptions } from "miniflare";
import { chromium } from "playwright-core";
import type { Browser, Page } from "playwright-core";
import { createBuilder } from "vite-plus";

import { TodoStore } from "./todo-store.ts";

/**
 * @hime5 plover-todo.todos.test.support.root
 * @internal
 */
export const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** @hime5 plover-todo.todos.test.support.compatibility-date */
const COMPATIBILITY_DATE = "2026-11-01";

/** @hime5 plover-todo.todos.test.support.rendered */
const RENDERED = '<ul id="todos"><li>first</li></ul>';

/** @hime5 plover-todo.todos.test.support.prerendered */
const PRERENDERED = "plover-todo prerendered at build time";

/** @hime5 plover-todo.todos.test.support.prerendered-file */
const prerenderedFile = Effect.gen(function* prerendered() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  return yield* fs.exists(path.join(ROOT, "dist", "client", "about.html"));
});

/** @internal */
export type Answer = Awaited<ReturnType<Miniflare["dispatchFetch"]>>;

/**
 * @hime5 plover-todo.todos.test.support.built
 * @internal
 */
export const built = Effect.promise(() =>
  createBuilder({ root: ROOT, mode: "production", logLevel: "silent" }),
).pipe(Effect.flatMap((builder) => Effect.promise(() => builder.buildApp())));

const scriptsIn = (
  ...segments: readonly string[]
): Effect.Effect<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* joined() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = path.join(ROOT, "dist", ...segments);
    const files = yield* fs.readDirectory(directory, { recursive: true });
    const read = (file: string): Effect.Effect<string, PlatformError.PlatformError> =>
      fs.readFileString(path.join(directory, file));
    const scripts = pipe(files, Arr.filter(Str.endsWith(".js")));
    const code = yield* Effect.forEach(scripts, read, { concurrency: 1 });
    return pipe(code, Arr.join("\n"));
  });

/** @hime5 plover-todo.todos.test.support.client-code */
const clientCode = scriptsIn("client", "assets");

/** @hime5 plover-todo.todos.test.support.worker-code */
const workerCode = scriptsIn("ssr");

/**
 * @hime5 plover-todo.todos.test.support.server-code-in
 * @internal
 */
export const serverCodeIn = Effect.gen(function* bundles() {
  const client = yield* clientCode;
  const worker = yield* workerCode;
  return {
    client: pipe(client, Str.includes(TodoStore.key)),
    worker: pipe(worker, Str.includes(TodoStore.key)),
  };
});

/** @hime5 plover-todo.todos.test.support.ssr */
const SSR = `${ROOT}/dist/ssr`;

/** @hime5 plover-todo.todos.test.support.entry */
const ENTRY = "index.js";

/** @hime5 plover-todo.todos.test.support.ssr-module */
type SsrModule = Readonly<{ type: "esm"; contents: string }>;

/** @hime5 plover-todo.todos.test.support.ssr-modules */
const ssrModules = Effect.gen(function* modules() {
  const fs = yield* FileSystem.FileSystem;
  const files = yield* fs.readDirectory(SSR, { recursive: true });
  const scripts = pipe(files, Arr.filter(Str.endsWith(".js")));
  const read = (
    file: string,
  ): Effect.Effect<readonly [string, SsrModule], PlatformError.PlatformError> =>
    fs
      .readFileString(`${SSR}/${file}`)
      .pipe(Effect.map((contents) => [file, { type: "esm", contents }] as const));
  return yield* Effect.forEach(scripts, read, { concurrency: 1 });
});

/** @internal */
export type AppWorker = NonNullable<MiniflareOptions["workers"]>[number];

/**
 * @hime5 plover-todo.todos.test.support.app-options
 * @internal
 */
export const appOptions: Effect.Effect<
  AppWorker,
  PlatformError.PlatformError,
  FileSystem.FileSystem
> = ssrModules.pipe(
  Effect.map((modules) => ({
    config: {
      name: "app",
      compatibilityDate: COMPATIBILITY_DATE,
      compatibilityFlags: ["nodejs_compat"],
      manifest: { mainModule: ENTRY, modules: Rec.fromEntries(modules) },
      assets: { directory: `${ROOT}/dist/client`, hasUserWorker: true },
    },
  })),
);

const disposed = (miniflare: Miniflare): Effect.Effect<void> =>
  Effect.promise(() => miniflare.dispose());

/**
 * @hime5 plover-todo.todos.test.support.with-miniflare
 * @internal
 */
export const withMiniflare = Effect.acquireRelease(
  appOptions.pipe(
    Effect.map((app) => new Miniflare({ workers: [app], unsafeRuntimeEnv: tailRuntimeEnv })),
  ),
  disposed,
);

const tracedWith =
  (tail: Effect.Success<ReturnType<typeof tailWorker>>) =>
  (app: AppWorker): Miniflare =>
    new Miniflare({
      workers: [
        {
          config: {
            ...app.config,
            experimental: { streamingTailConsumers: [{ worker: tail.config.name }] },
          },
        },
        tail,
      ],
      unsafeRuntimeEnv: tailRuntimeEnv,
    });

/**
 * @hime5 plover-todo.todos.test.support.with-traced-miniflare
 * @internal
 */
export const withTracedMiniflare = Effect.acquireRelease(
  tailWorker({ serviceName: "plover-todo" }).pipe(
    Effect.flatMap((tail) => appOptions.pipe(Effect.map(tracedWith(tail)))),
  ),
  disposed,
);

const fetched = (miniflare: Miniflare, url: URL): Effect.Effect<Answer> =>
  Effect.promise(() => miniflare.dispatchFetch(url));

/** @internal */
export const textOf = (answer: Answer): Effect.Effect<string> =>
  Effect.promise(() => answer.text());

/** @internal */
export const workerAnswers = (
  miniflare: Miniflare,
): Effect.Effect<
  Readonly<{
    rendered: boolean;
    missing: number;
    missingPage: boolean;
    api: unknown;
    policy: string | null;
    prerendered: Readonly<{ file: boolean; served: boolean; policy: string | null }>;
  }>,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* answers() {
    const url = yield* Effect.promise(() => miniflare.ready);
    const answer = yield* fetched(miniflare, url);
    const page = yield* textOf(answer);
    const missing = yield* fetched(miniflare, new URL("/nope", url));
    const missingPage = yield* textOf(missing);
    const api = yield* fetched(miniflare, new URL("/api/todos", url)).pipe(
      Effect.flatMap((response) => Effect.promise(() => response.json())),
    );
    const about = yield* fetched(miniflare, new URL("/about", url));
    const aboutPage = yield* textOf(about);
    const file = yield* prerenderedFile;
    return {
      prerendered: {
        file,
        served: pipe(aboutPage, Str.includes(PRERENDERED)),
        policy: about.headers.get("content-security-policy"),
      },
      rendered: pipe(page, Str.includes(RENDERED)),
      missing: missing.status,
      missingPage: pipe(missingPage, Str.includes('<h1 id="missing">Not found</h1>')),
      api,
      policy: answer.headers.get("content-security-policy"),
    };
  });

/**
 * @hime5 plover-todo.todos.test.support.with-browser
 * @internal
 */
export const withBrowser = Effect.acquireRelease(
  Effect.promise(() => chromium.launch({ channel: "chrome" })),
  (browser) => Effect.promise(() => browser.close()),
);

/** @hime5 plover-todo.todos.test.support.policy-violation */
const POLICY_VIOLATION = "Content Security Policy";

/** @hime5 plover-todo.todos.test.support.violations */
const violations: string[] = [];

const watched = (page: Page): Page =>
  page.on("console", (message) => {
    if (pipe(message.text(), Str.includes(POLICY_VIOLATION))) {
      violations.push(message.text());
    }
  });

/** @internal */
export const policyViolations = (): readonly string[] => [...violations];

const opened = (browser: Browser, url: URL): Effect.Effect<Page> =>
  Effect.promise(() => browser.newPage()).pipe(
    Effect.map(watched),
    Effect.tap((page) => Effect.promise(() => page.goto(url.href, { waitUntil: "networkidle" }))),
  );

const shown = (page: Page, selector: string, text = "second"): Effect.Effect<void> =>
  Effect.promise(() => page.locator(selector).filter({ hasText: text }).waitFor());

const clicked = (page: Page): Effect.Effect<readonly string[]> =>
  Effect.promise(() => page.click("#add")).pipe(
    Effect.andThen(shown(page, "#added")),
    Effect.andThen(shown(page, "#todos li")),
    Effect.andThen(Effect.promise(() => page.locator("#todos li").allTextContents())),
  );

const bumpedTwice = (page: Page): Effect.Effect<readonly string[]> =>
  Effect.promise(() => page.click("#bump")).pipe(
    Effect.andThen(shown(page, "#doubled", "2")),
    Effect.andThen(Effect.promise(() => page.click("#bump"))),
    Effect.andThen(shown(page, "#doubled", "4")),
    Effect.andThen(Effect.promise(() => page.locator("#doubled").allTextContents())),
  );

/** @internal */
export const browserClicks = (
  url: URL,
): Effect.Effect<Readonly<{ todos: readonly string[]; doubled: readonly string[] }>> =>
  Effect.gen(function* clicks() {
    const browser = yield* withBrowser;
    const page = yield* opened(browser, url);
    const todos = yield* clicked(page);
    const doubled = yield* bumpedTwice(page);
    return { todos, doubled };
  }).pipe(Effect.scoped);

/** @hime5 plover-todo.todos.test.support.logs-sent */
const LOGS_SENT = "/_otlp/v1/logs";

/** @hime5 plover-todo.todos.test.support.hidden */
const HIDDEN = `
Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
document.dispatchEvent(new Event("visibilitychange"));
`;

/** @internal */
export const clickedAndLeft = (url: URL): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* clickOnce() {
    const browser = yield* withBrowser;
    const page = yield* opened(browser, url);
    yield* clicked(page);
    yield* bumpedTwice(page);
    yield* Effect.promise(() =>
      Promise.all([
        page.waitForResponse((response) => new URL(response.url()).pathname === LOGS_SENT),
        page.evaluate(HIDDEN),
      ]),
    );
    yield* Effect.promise(() => page.goto("about:blank"));
  });

/** @hime5 plover-todo.todos.test.support.list-call */
const LIST_CALL = "/_api/ListTodos";

/** @hime5 plover-todo.todos.test.support.settle-milliseconds */
const SETTLE_MILLISECONDS = 1500;

const listCallsOf = (page: Page): Effect.Effect<() => number> =>
  Effect.sync(() => {
    const urls: string[] = [];
    page.on("request", (request) => {
      urls.push(request.url());
    });
    return () => pipe(urls, Arr.filter(Str.includes(LIST_CALL)), Arr.length);
  });

/** @internal */
export const browserRefresh = (
  url: URL,
): Effect.Effect<Readonly<{ before: number; after: number }>> =>
  Effect.gen(function* refresh() {
    const browser = yield* withBrowser;
    const page = yield* Effect.promise(() => browser.newPage());
    const listCalls = yield* listCallsOf(page);
    yield* Effect.promise(() => page.goto(url.href, { waitUntil: "networkidle" }));
    yield* Effect.sleep(SETTLE_MILLISECONDS);
    const before = listCalls();
    yield* Effect.promise(() => page.click("#refresh"));
    yield* Effect.sleep(SETTLE_MILLISECONDS);
    return { before, after: listCalls() };
  }).pipe(Effect.scoped);

/** @internal */
export const browserAdd = (
  url: URL,
): Effect.Effect<Readonly<{ calls: number; todos: readonly string[] }>> =>
  Effect.gen(function* add() {
    const browser = yield* withBrowser;
    const page = yield* Effect.promise(() => browser.newPage());
    yield* Effect.promise(() => page.goto(url.href, { waitUntil: "networkidle" }));
    yield* Effect.sleep(SETTLE_MILLISECONDS);
    const listCalls = yield* listCallsOf(page);
    const todos = yield* clicked(page);
    yield* Effect.sleep(SETTLE_MILLISECONDS);
    return { calls: listCalls(), todos };
  }).pipe(Effect.scoped);
