import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Path, pipe, Array as Arr, String as Str } from "effect";
import type { PlatformError } from "effect";
import type { Miniflare, RequestInit } from "miniflare";
import { expect, test } from "vite-plus/test";

import { app } from "./app.ts";

const { appRoot, built, withMiniflare } = ploverTodo;

type Answer = Awaited<ReturnType<Miniflare["dispatchFetch"]>>;

const textOf = (answer: Answer): Effect.Effect<string> => Effect.promise(() => answer.text());

/** @hime5 plover-todo.site.test.icons */
const ICONS = ["favicon.ico", "icon.svg", "apple-touch-icon.png", "icon-192.png", "icon-512.png"];

/** @hime5 plover-todo.site.test.icon-files */
const iconFiles = Effect.gen(function* icons() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  return yield* Effect.forEach(
    ICONS,
    (icon) => fs.exists(path.join(appRoot, "dist", "client", icon)),
    {
      concurrency: 1,
    },
  );
});

const asked = (
  miniflare: Miniflare,
  path: string,
  accept: string,
): Effect.Effect<Readonly<{ status: number; type: string | null; body: string }>> =>
  Effect.gen(function* ask() {
    const url = yield* Effect.promise(() => miniflare.ready);
    const answer = yield* Effect.promise(() =>
      miniflare.dispatchFetch(new URL(path, url), { headers: { accept } }),
    );
    const body = yield* textOf(answer);
    return { status: answer.status, type: answer.headers.get("content-type"), body };
  });

const siteAnswers = (
  miniflare: Miniflare,
): Effect.Effect<
  Readonly<{
    icons: readonly boolean[];
    problem: Readonly<{ status: number; type: string | null }>;
    broken: Readonly<{ status: number; page: boolean }>;
    health: number;
    robots: string;
    manifest: string | null;
    head: readonly boolean[];
  }>,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* site() {
    const icons = yield* iconFiles;
    const problem = yield* asked(miniflare, "/nope", "application/json");
    const broken = yield* asked(miniflare, "/broken", "text/html");
    const health = yield* asked(miniflare, "/_health", "application/json");
    const robots = yield* asked(miniflare, "/robots.txt", "text/plain");
    const manifest = yield* asked(miniflare, "/manifest.webmanifest", "*/*");
    const about = yield* asked(miniflare, "/about", "text/html");
    const head = pipe(
      [
        `<title data-eui>About | ${app.site.name}</title>`,
        '<meta name="description" content="What the plover sample app proves."',
        `<html lang="${app.i18n.defaultLocale}"`,
        '<meta name="robots" content="noindex, nofollow"',
        '<link rel="manifest" href="/manifest.webmanifest"',
      ],
      Arr.map((part) => pipe(about.body, Str.includes(part))),
    );
    return {
      icons,
      problem: { status: problem.status, type: problem.type },
      broken: {
        status: broken.status,
        page: pipe(broken.body, Str.includes(">This page could not be shown</h1>")),
      },
      health: health.status,
      robots: robots.body,
      manifest: manifest.type,
      head,
    };
  });

const operationsAnswers = (
  miniflare: Miniflare,
): Effect.Effect<
  Readonly<{
    ready: Readonly<{ status: number; ready: boolean }>;
    subprocessors: Readonly<{ status: number; type: string | null }>;
  }>
> =>
  Effect.gen(function* operations() {
    const ready = yield* asked(miniflare, "/_ready", "application/json");
    const subprocessors = yield* asked(miniflare, "/_subprocessors.json", "application/json");
    return {
      ready: { status: ready.status, ready: pipe(ready.body, Str.includes('"status":"ready"')) },
      subprocessors: { status: subprocessors.status, type: subprocessors.type },
    };
  });

/** @hime5 plover-todo.site.test.burst-targets */
const BURST_TARGETS: readonly Readonly<{ path: string; init?: RequestInit }>[] = [
  { path: "/" },
  { path: "/api/todos" },
  { path: "/robots.txt" },
  { path: "/assets/missing-burst.js" },
  { path: "/nope" },
  { path: "/_otlp/v1/logs", init: { method: "POST", body: "{}" } },
];

/** @hime5 plover-todo.site.test.burst-rounds */
const BURST_ROUNDS = 14;

/** @hime5 plover-todo.site.test.server-errors-from */
const SERVER_ERRORS_FROM = 500;

const burstStatuses = (miniflare: Miniflare): Effect.Effect<readonly number[]> =>
  Effect.gen(function* burst() {
    const url = yield* Effect.promise(() => miniflare.ready);
    return yield* Effect.forEach(
      Arr.flatten(Arr.replicate(BURST_TARGETS, BURST_ROUNDS)),
      ({ path, init }) =>
        Effect.promise(() => miniflare.dispatchFetch(new URL(path, url), init)).pipe(
          Effect.tap((answer) => textOf(answer)),
          Effect.map((answer) => answer.status),
        ),
      { concurrency: "unbounded" },
    );
  });

/** @hime5 plover-todo.site.test.not-found */
const NOT_FOUND = 404;

/** @hime5 plover-todo.site.test.server-error */
const SERVER_ERROR = 500;

/** @hime5 plover-todo.site.test.ok */
const OK = 200;

test("plover serves what every app needs without app code: icons, a 404 and an error page, problem details, health, readiness, subprocessors, robots and a manifest", () =>
  Effect.gen(function* site() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const answers = yield* siteAnswers(miniflare);
    const operations = yield* operationsAnswers(miniflare);

    expect({ ...answers, ...operations }).toStrictEqual({
      icons: [true, true, true, true, true],
      problem: { status: NOT_FOUND, type: "application/problem+json" },
      broken: { status: SERVER_ERROR, page: true },
      health: OK,
      robots: "User-agent: *\nDisallow: /\n",
      manifest: "application/manifest+json",
      head: [true, true, true, true, true],
      ready: { status: OK, ready: true },
      subprocessors: { status: OK, type: "application/json" },
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

test("a Worker that has just started answers many requests that arrive together without hanging", () =>
  Effect.gen(function* together() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const statuses = yield* burstStatuses(miniflare);

    expect(
      pipe(
        statuses,
        Arr.filter((status) => status >= SERVER_ERRORS_FROM),
      ),
    ).toStrictEqual([]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
