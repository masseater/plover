import { once } from "node:events";
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";

import { ogImageOf } from "@r_masseater/plover-ui/og-image";
import { attributeOf, textOf } from "@r_masseater/quinvaro";
import {
  Array as Arr,
  Boolean as Bool,
  Effect,
  FileSystem,
  Option,
  Path,
  Pool,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError, Scope } from "effect";

import type { Files } from "#/build-files/index.ts";
import { hasExtension } from "#/build-files/index.ts";

import { elementsOf } from "./html-ast.ts";
import { cardFont, ogCardOf } from "./og-card.ts";
import type { Shown } from "./og-card.ts";
import { decodedPath } from "./prerender-paths.ts";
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

/** @hime5 plover.og-images.worker-script */
const WORKER_SCRIPT = Bool.match(hasExtension("ts")(import.meta.url), {
  onTrue: () => "../og-worker.ts",
  onFalse: () => "./og-worker.mjs",
});

const started = (): Worker => new Worker(new URL(WORKER_SCRIPT, import.meta.url));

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
export const ogWritten =
  (target: PrerenderTarget, render: OgRenderer) =>
  (page: string, html: string): Effect.Effect<void, PlatformError.PlatformError, Files> =>
    Effect.gen(function* write() {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const relative = pipe(
        ogImageOf(target.base, page),
        Str.slice(target.base.length),
        decodedPath,
      );
      const file = path.join(target.client, relative);
      yield* fs.makeDirectory(path.dirname(file), { recursive: true });
      const png = yield* render(html);
      yield* fs.writeFile(file, png);
    });
