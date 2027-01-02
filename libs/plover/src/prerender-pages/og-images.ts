import { once } from "node:events";
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";

import { ogImageOf } from "@r_masseater/plover-ui/og-image";
import { attributeOf, textOf } from "@r_masseater/quinvaro";
import { Array as Arr, Effect, FileSystem, Option, Path, Pool, Schema, pipe } from "effect";
import type { PlatformError, Scope } from "effect";

import type { Files } from "#/build-files/index.ts";

import { elementsOf } from "./html-ast.ts";
import { cardFont, ogCardOf } from "./og-card.ts";
import type { Shown } from "./og-card.ts";
import { insideBase } from "./prerender-paths.ts";
import type { PrerenderTarget } from "./prerender-paths.ts";

const metaContent = (html: string, name: string): string =>
  pipe(
    elementsOf(html),
    Arr.findFirst(
      (element) =>
        element.tagName === "meta" && Option.contains(attributeOf("name")(element), name),
    ),
    Option.flatMap((element) => attributeOf("content")(element)),
    Option.getOrElse(() => ""),
  );

const shownOf = (html: string): Shown => ({
  title: pipe(
    elementsOf(html),
    Arr.findFirst((element) => element.tagName === "title"),
    Option.map(textOf),
    Option.getOrElse(() => ""),
  ),
  description: metaContent(html, "description"),
});

/** @hime5 plover.og-images.spare-threads */
const SPARE_THREADS = 1;

/**
 * @hime5 plover.og-images.og-renderer
 * @internal
 */
export type OgRenderer = (html: string) => Effect.Effect<Uint8Array>;

const decodePng = Schema.decodeUnknownEffect(Schema.Uint8Array);

/** @hime5 plover.og-images.no-transfer */
const NO_TRANSFER: [] = [];

const started = (): Worker =>
  new Worker(new URL(import.meta.resolve("@r_masseater/plover/og-worker")));

const drawingWorker: Effect.Effect<Worker, never, Scope.Scope> = Effect.acquireRelease(
  Effect.sync(started),
  (worker) => Effect.promise(() => worker.terminate()),
);

const pngFrom =
  (svg: string) =>
  (worker: Worker): Effect.Effect<Uint8Array> =>
    Effect.promise((signal) => {
      const answered = once(worker, "message", { signal });
      worker.postMessage(svg, NO_TRANSFER);
      return answered;
    }).pipe(
      Effect.map(([png]: readonly unknown[]) => png),
      Effect.flatMap(decodePng),
      Effect.orDie,
    );

/** @internal */
export const ogRenderer: Effect.Effect<
  OgRenderer,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Scope.Scope
> = Effect.gen(function* renderer() {
  const font = yield* cardFont;
  const pool = yield* Pool.make({
    acquire: drawingWorker,
    size: Math.max(SPARE_THREADS, availableParallelism() - SPARE_THREADS),
  });
  return (html) => {
    const drawn = pngFrom(ogCardOf(font)(shownOf(html)));
    return pool.pipe(Pool.get, Effect.flatMap(drawn), Effect.scoped);
  };
});

/** @internal */
export const ogWritten = (
  target: PrerenderTarget,
  render: OgRenderer,
): ((page: string, html: string) => Effect.Effect<void, PlatformError.PlatformError, Files>) =>
  Effect.fnUntraced(function* write(
    page: string,
    html: string,
  ): Effect.fn.Return<void, PlatformError.PlatformError, Files> {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const image = ogImageOf(target.base, page);
    const file = path.join(target.client, insideBase(target.base, image));
    yield* fs.makeDirectory(path.dirname(file), { recursive: true });
    const png = yield* render(html);
    yield* fs.writeFile(file, png);
  });
