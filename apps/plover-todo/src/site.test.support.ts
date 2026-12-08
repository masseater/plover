import { Array as Arr, Effect, FileSystem, Path, String as Str, pipe } from "effect";
import type { PlatformError } from "effect";
import type { Miniflare } from "miniflare";

import { ROOT, textOf } from "./todos.test.support.ts";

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

/** @hime5 plover-todo.site.test.support.icons */
const ICONS = ["favicon.ico", "icon.svg", "apple-touch-icon.png", "icon-192.png", "icon-512.png"];

/** @hime5 plover-todo.site.test.support.icon-files */
const iconFiles = Effect.gen(function* icons() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  return yield* Effect.forEach(
    ICONS,
    (icon) => fs.exists(path.join(ROOT, "dist", "client", icon)),
    {
      concurrency: 1,
    },
  );
});

/** @internal */
export const siteAnswers = (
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
        "<title data-eui>About | plover-todo</title>",
        '<meta name="description" content="What the plover sample app proves."',
        '<html lang="en"',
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
        page: pipe(broken.body, Str.includes('<h1 id="failed">Something broke</h1>')),
      },
      health: health.status,
      robots: robots.body,
      manifest: manifest.type,
      head,
    };
  });
