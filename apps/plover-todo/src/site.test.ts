import { Effect, FileSystem, Path, pipe, Array as Arr, String as Str } from "effect";
import type { PlatformError } from "effect";
import { HttpBody, HttpClientRequest } from "effect/http";
import { expect, test } from "vite-plus/test";

import { app } from "./app.ts";

const { appRoot, built, withApp, localRuntime } = ploverTodo;

type Served = Effect.Success<typeof withApp>;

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
  { client }: Served,
  path: string,
  accept: string,
): Effect.Effect<Readonly<{ status: number; type: string | undefined; body: string }>> =>
  Effect.gen(function* ask() {
    const answer = yield* client.get(path, { headers: { accept } });
    const body = yield* answer.text;
    return { status: answer.status, type: answer.headers["content-type"], body };
  }).pipe(Effect.orDie);

const siteAnswers = (
  served: Served,
): Effect.Effect<
  Readonly<{
    icons: readonly boolean[];
    problem: Readonly<{ status: number; type: string | undefined }>;
    broken: Readonly<{ status: number; page: boolean }>;
    health: number;
    robots: string;
    manifest: string | undefined;
    head: readonly boolean[];
  }>,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* site() {
    const icons = yield* iconFiles;
    const problem = yield* asked(served, "/nope", "application/json");
    const broken = yield* asked(served, "/broken", "text/html");
    const health = yield* asked(served, "/_health", "application/json");
    const robots = yield* asked(served, "/robots.txt", "text/plain");
    const manifest = yield* asked(served, "/manifest.webmanifest", "*/*");
    const about = yield* asked(served, "/about", "text/html");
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
  served: Served,
): Effect.Effect<
  Readonly<{
    ready: Readonly<{ status: number; ready: boolean }>;
    subprocessors: Readonly<{ status: number; type: string | undefined }>;
  }>
> =>
  Effect.gen(function* operations() {
    const ready = yield* asked(served, "/_ready", "application/json");
    const subprocessors = yield* asked(served, "/_subprocessors.json", "application/json");
    return {
      ready: { status: ready.status, ready: pipe(ready.body, Str.includes('"status":"ready"')) },
      subprocessors: { status: subprocessors.status, type: subprocessors.type },
    };
  });

/** @hime5 plover-todo.site.test.burst-targets */
const BURST_TARGETS: readonly HttpClientRequest.HttpClientRequest[] = [
  HttpClientRequest.get("/"),
  HttpClientRequest.get("/api/todos"),
  HttpClientRequest.get("/robots.txt"),
  HttpClientRequest.get("/assets/missing-burst.js"),
  HttpClientRequest.get("/nope"),
  HttpClientRequest.post("/_otlp/v1/logs", { body: HttpBody.text("{}") }),
];

/** @hime5 plover-todo.site.test.burst-rounds */
const BURST_ROUNDS = 14;

/** @hime5 plover-todo.site.test.server-errors-from */
const SERVER_ERRORS_FROM = 500;

const burstStatuses = ({ client }: Served): Effect.Effect<readonly number[]> =>
  Effect.forEach(
    Arr.flatten(Arr.replicate(BURST_TARGETS, BURST_ROUNDS)),
    (request) =>
      client.execute(request).pipe(
        Effect.tap(({ text }) => text),
        Effect.map(({ status }) => status),
      ),
    { concurrency: "unbounded" },
  ).pipe(Effect.orDie);

/** @hime5 plover-todo.site.test.not-found */
const NOT_FOUND = 404;

/** @hime5 plover-todo.site.test.server-error */
const SERVER_ERROR = 500;

/** @hime5 plover-todo.site.test.ok */
const OK = 200;

test("plover serves what every app needs without app code: icons, a 404 and an error page, problem details, health, readiness, subprocessors, robots and a manifest", () =>
  Effect.gen(function* site() {
    yield* built;
    const served = yield* withApp;
    const answers = yield* siteAnswers(served);
    const operations = yield* operationsAnswers(served);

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
  }).pipe(Effect.scoped, Effect.provide(localRuntime), Effect.runPromise));

test("a Worker that has just started answers many requests that arrive together without hanging", () =>
  Effect.gen(function* together() {
    yield* built;
    const served = yield* withApp;
    const statuses = yield* burstStatuses(served);

    expect(
      pipe(
        statuses,
        Arr.filter((status) => status >= SERVER_ERRORS_FROM),
      ),
    ).toStrictEqual([]);
  }).pipe(Effect.scoped, Effect.provide(localRuntime), Effect.runPromise));
