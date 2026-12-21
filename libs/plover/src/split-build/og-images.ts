import { once } from "node:events";
import { availableParallelism } from "node:os";
import { promisify } from "node:util";
import { Worker } from "node:worker_threads";
import { inflate } from "node:zlib";

import { ogImageOf } from "@r_masseater/plover-ui/og-image.ts";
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

import { elementsOf } from "./html-ast.ts";
import type { PrerenderTarget } from "./prerender-paths.ts";

/**
 * @hime5 plover.og-images.files
 * @internal
 */
export type Files = FileSystem.FileSystem | Path.Path;

/** @hime5 plover.og-images.word */
const WORD = 4;

/** @hime5 plover.og-images.half-word */
const HALF_WORD = 2;

/** @hime5 plover.og-images.woff-layout */
const WOFF = { header: 44, entry: 20, flavorAt: 4, countAt: 12 } as const;

/** @hime5 plover.og-images.sfnt-layout */
const SFNT = { header: 12, entry: 16 } as const;

/** @hime5 plover.og-images.entry-fields */
const ENTRY_FIELDS = { tag: 0, offset: 1, stored: 2, length: 3, checksum: 4 } as const;

/** @hime5 plover.og-images.table */
interface Table {
  readonly tag: number;
  readonly checksum: number;
  readonly data: Uint8Array;
}

const inflated = promisify(inflate);

const padded = (bytes: number): number => Math.ceil(bytes / WORD) * WORD;

const fieldAt =
  (view: DataView, at: number) =>
  (field: keyof typeof ENTRY_FIELDS): number =>
    view.getUint32(at + WORD * ENTRY_FIELDS[field]);

const tableAt =
  (woff: Uint8Array, view: DataView) =>
  (index: number): Effect.Effect<Table> => {
    const field = fieldAt(view, WOFF.header + index * WOFF.entry);
    const raw = woff.subarray(field("offset"), field("offset") + field("stored"));
    const data: Effect.Effect<Uint8Array> = Bool.match(field("stored") < field("length"), {
      onTrue: () =>
        Effect.promise(() => inflated(raw)).pipe(
          Effect.map((out): Uint8Array => new Uint8Array(out)),
        ),
      onFalse: () => Effect.succeed<Uint8Array>(raw),
    });
    return data.pipe(
      Effect.map((bytes) => ({ tag: field("tag"), checksum: field("checksum"), data: bytes })),
    );
  };

const directoryWritten = (write: DataView, flavor: number, count: number): void => {
  const selector = Math.floor(Math.log2(count));
  const range = HALF_WORD ** selector * SFNT.entry;
  write.setUint32(ENTRY_FIELDS.tag, flavor);
  write.setUint16(WORD, count);
  write.setUint16(WORD + HALF_WORD, range);
  write.setUint16(WORD * HALF_WORD, selector);
  write.setUint16(WORD * HALF_WORD + HALF_WORD, count * SFNT.entry - range);
};

const tableWritten =
  (out: Uint8Array, write: DataView) =>
  (offset: number, { tag, checksum, data }: Table, index: number): number => {
    const at = SFNT.header + index * SFNT.entry;
    write.setUint32(at + WORD * ENTRY_FIELDS.tag, tag);
    write.setUint32(at + WORD * ENTRY_FIELDS.offset, checksum);
    write.setUint32(at + WORD * ENTRY_FIELDS.stored, offset);
    write.setUint32(at + WORD * ENTRY_FIELDS.length, data.length);
    out.set(data, offset);
    return offset + padded(data.length);
  };

/** @internal */
export const sfntOf = (woff: Uint8Array): Effect.Effect<Uint8Array> =>
  Effect.gen(function* sfnt() {
    const view = new DataView(woff.buffer, woff.byteOffset, woff.byteLength);
    const tables = yield* Effect.all(
      Arr.makeBy(view.getUint16(WOFF.countAt), tableAt(woff, view)),
      {
        concurrency: 1,
      },
    );
    const start = SFNT.header + tables.length * SFNT.entry;
    const out = new Uint8Array(
      Arr.reduce(tables, start, (total, { data }) => total + padded(data.length)),
    );
    const write = new DataView(out.buffer);
    directoryWritten(write, view.getUint32(WOFF.flavorAt), tables.length);
    Arr.reduce(tables, start, tableWritten(out, write));
    return out;
  });

/** @hime5 plover.og-images.font-weight */
const FONT_WEIGHT = "700-normal.woff";

/** @hime5 plover.og-images.font-family */
const FONT_FAMILY = "BIZ UDPGothic";

const fontDirectory: Effect.Effect<string, PlatformError.PlatformError, Path.Path> = Path.Path.pipe(
  Effect.flatMap((path) =>
    path.fromFileUrl(new URL(import.meta.resolve("@fontsource/biz-udpgothic/package.json"))).pipe(
      Effect.map((manifest) => path.join(path.dirname(manifest), "files")),
      Effect.orDie,
    ),
  ),
);

const ogFonts: Effect.Effect<readonly string[], PlatformError.PlatformError, Files | Scope.Scope> =
  Effect.gen(function* fonts() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* fontDirectory;
    const temporary = yield* fs.makeTempDirectoryScoped();
    const names = yield* fs.readDirectory(directory);
    const chosen = pipe(names, Arr.filter(Str.endsWith(FONT_WEIGHT)));
    const converted = (
      name: string,
      index: number,
    ): Effect.Effect<string, PlatformError.PlatformError> => {
      const file = path.join(temporary, `${index.toString()}.ttf`);
      return fs.readFile(path.join(directory, name)).pipe(
        Effect.flatMap(sfntOf),
        Effect.flatMap((sfnt) => fs.writeFile(file, sfnt)),
        Effect.as(file),
      );
    };
    return yield* Effect.all(pipe(chosen, Arr.map(converted)), { concurrency: 1 });
  });

/** @hime5 plover.og-images.segmenter */
const segmenter = new Intl.Segmenter("und", { granularity: "grapheme" });

/** @hime5 plover.og-images.most-lines */
const MOST_LINES = 2;

const linesOf = (text: string, width: number): readonly string[] =>
  pipe(
    Arr.fromIterable(segmenter.segment(text)),
    Arr.map(({ segment }) => segment),
    Arr.chunksOf(width),
    Arr.map(Arr.join("")),
    Arr.take(MOST_LINES),
  );

const escapedXml = (text: string): string =>
  pipe(
    text,
    Str.replaceAll("&", "&amp;"),
    Str.replaceAll("<", "&lt;"),
    Str.replaceAll(">", "&gt;"),
  );

/**
 * @hime5 plover.og-images.shown
 * @internal
 */
export interface Shown {
  readonly title: string;
  readonly description: string;
}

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

/** @hime5 plover.og-images.text-block */
interface TextBlock {
  readonly top: number;
  readonly size: number;
  readonly width: number;
  readonly fill: string;
}

/** @hime5 plover.og-images.title-block */
const TITLE: TextBlock = { top: 260, size: 64, width: 22, fill: "#f5f6f7" };

/** @hime5 plover.og-images.description-block */
const DESCRIPTION: TextBlock = { top: 470, size: 32, width: 44, fill: "#b9c0c7" };

/** @hime5 plover.og-images.line-height */
const LINE_HEIGHT = 1.25;

/** @hime5 plover.og-images.frame */
const FRAME =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#14181c"/><rect width="24" height="630" fill="#f2b84b"/>';

const blockOf = (text: string, { top, size, width, fill }: TextBlock): string => {
  const spans = pipe(
    linesOf(text, width),
    Arr.map(
      (line, index) =>
        `<tspan x="96" y="${(top + index * size * LINE_HEIGHT).toString()}">${escapedXml(line)}</tspan>`,
    ),
    Arr.join(""),
  );
  return `<text font-family="${FONT_FAMILY}" font-size="${size.toString()}" font-weight="700" fill="${fill}">${spans}</text>`;
};

/** @internal */
export const ogSvgOf = ({ title, description }: Shown): string =>
  `${FRAME}${blockOf(title, TITLE)}${blockOf(description, DESCRIPTION)}</svg>`;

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
const WORKER_SCRIPT = Bool.match(Str.endsWith(".ts")(import.meta.url), {
  onTrue: () => "../og-worker.ts",
  onFalse: () => "./og-worker.mjs",
});

const workerOf = (fontFiles: readonly string[]): Effect.Effect<Worker, never, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.sync(
      () =>
        new Worker(new URL(WORKER_SCRIPT, import.meta.url), {
          workerData: { fontFiles, family: FONT_FAMILY },
        }),
    ),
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
  Files | Scope.Scope
> = Effect.gen(function* renderer() {
  const fontFiles = yield* ogFonts;
  const pool = yield* Pool.make({
    acquire: workerOf(fontFiles),
    size: Math.max(SPARE_THREADS, availableParallelism() - SPARE_THREADS),
  });
  return (html) => {
    const drawn = pngFrom(ogSvgOf(shownOf(html)));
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
      const relative = pipe(ogImageOf(target.base, page), Str.slice(target.base.length));
      const file = path.join(target.client, relative);
      yield* fs.makeDirectory(path.dirname(file), { recursive: true });
      const png = yield* render(html);
      yield* fs.writeFile(file, png);
    });
