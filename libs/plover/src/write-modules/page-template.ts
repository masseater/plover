import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Path,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { ViteBuilder } from "vite-plus";

import { APP, CLIENT_ENTRY, PAGE_ID, THEME_SHEET_URL, exists } from "#/app-files/index.ts";
import { BuildError } from "#/build-error/index.ts";
import { CLIENT } from "#/build-files/index.ts";
import type { Declared } from "#/declare-site/index.ts";
import { unnamedSheets } from "#/style-theme/index.ts";

import { literal } from "./codegen.ts";
import type { Code } from "./codegen.ts";
import type { BuiltPages, Failure } from "./source-context.ts";

/**
 * @hime5 plover.page-template.page-template
 * @internal
 */
export interface PageTemplate {
  readonly scripts: readonly string[];
  readonly styles: readonly string[];
  readonly preloads: readonly string[];
}

/** @hime5 plover.page-template.client-output */
interface ClientOutput extends BuiltPages {
  readonly screens: readonly string[];
}

/**
 * @hime5 plover.page-template.no-pages
 * @internal
 */
export const NO_PAGES = "";

/** @hime5 plover.page-template.no-client */
const NO_CLIENT: ClientOutput = { template: NO_PAGES, pageTags: {}, screens: [] };

/** @hime5 plover.page-template.manifest */
const MANIFEST = ".vite/manifest.json";

/** @hime5 plover.page-template.files */
const Files = Schema.String.pipe(Schema.Array, Schema.optional);

/** @hime5 plover.page-template.manifest-chunk */
const ManifestChunk = Schema.Struct({
  file: Schema.String,
  isEntry: Schema.optional(Schema.Boolean),
  css: Files,
  imports: Files,
  dynamicImports: Files,
});

type Chunk = typeof ManifestChunk.Type;

/** @hime5 plover.split-build.page-template.manifest */
type Manifest = Readonly<Record<string, Chunk>>;

const decodeManifest = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Record(Schema.String, ManifestChunk)),
);

const tag =
  (render: (url: string) => string) =>
  (urls: readonly string[]): Effect.Effect<readonly string[], Schema.SchemaError> =>
    Effect.forEach(urls, (url) => literal(url).pipe(Effect.map(render)), { concurrency: 1 });

const stylesheet = tag((url) => `<link rel="stylesheet" href=${url} />`);

const modulePreload = tag((url) => `<link rel="modulepreload" href=${url} />`);

const moduleScript = tag((url) => `<script type="module" src=${url}></script>`);

/** @hime5 plover.page-template.head */
const HEAD = [
  "<!doctype html>",
  "<html>",
  "<head>",
  '<meta charset="utf-8" />',
  '<meta name="viewport" content="width=device-width, initial-scale=1" />',
];

/** @hime5 plover.page-template.body */
const BODY = ["</head>", "<body>", '<div id="app"><!--app-html--></div>'];

/** @internal */
export const pageTemplate = ({ scripts, styles, preloads }: PageTemplate): Code =>
  Effect.all(
    {
      sheets: stylesheet(styles),
      modules: modulePreload(preloads),
      entries: moduleScript(scripts),
    },
    { concurrency: 1 },
  ).pipe(
    Effect.map(({ sheets, modules, entries }) =>
      pipe(
        [...HEAD, ...sheets, ...modules, ...BODY, ...entries, "</body>", "</html>"],
        Arr.join(""),
      ),
    ),
  );

/** @internal */
export const devTemplate: Effect.Effect<string, Failure> = pageTemplate({
  scripts: [`/@id/${CLIENT_ENTRY}`],
  styles: [THEME_SHEET_URL],
  preloads: [],
});

const entryOf = (manifest: Manifest): Effect.Effect<Chunk, BuildError> =>
  Effect.fromOption(
    pipe(
      Rec.values(manifest),
      Arr.findFirst((chunk) => chunk.isEntry === true),
    ),
  ).pipe(
    Effect.mapError(() =>
      BuildError.make({ message: "plover found no entry in the client manifest." }),
    ),
  );

const filesOf = (files: readonly string[] | undefined): readonly string[] =>
  Option.getOrElse(Option.fromUndefinedOr(files), (): readonly string[] => []);

const importedFiles = (manifest: Manifest, chunk: Chunk): readonly string[] =>
  pipe(
    filesOf(chunk.imports),
    Arr.flatMap((key) =>
      pipe(
        Rec.get(manifest, key),
        Option.map((found) => [found.file, ...importedFiles(manifest, found)]),
        Option.getOrElse((): readonly string[] => []),
      ),
    ),
    Arr.dedupe,
  );

const urlOf =
  (base: string) =>
  (file: string): string =>
    `${base}${file}`;

/** @hime5 plover.write-modules.page-template.follow */
type Follow = (key: string) => boolean;

const reachedFrom =
  (manifest: Manifest, follow: Follow) =>
  (start: Chunk): readonly Chunk[] => {
    const found = new Set<Chunk>([start]);
    for (const chunk of found) {
      const dynamic = pipe(filesOf(chunk.dynamicImports), Arr.filter(follow));
      for (const key of [...filesOf(chunk.imports), ...dynamic]) {
        for (const next of Option.toArray(Rec.get(manifest, key))) {
          found.add(next);
        }
      }
    }
    return Arr.fromIterable(found);
  };

const pageNameOf = (key: string): Option.Option<string> =>
  Option.liftPredicate(key, Str.includes(PAGE_ID)).pipe(
    Option.flatMap(() => pipe(key, Str.split(PAGE_ID), Arr.last)),
  );

const sheetsOf = (chunks: readonly Chunk[]): readonly string[] =>
  pipe(
    chunks,
    Arr.flatMap(({ css }) => filesOf(css)),
    Arr.dedupe,
  );

/** @hime5 plover.page-template.output */
interface Output {
  readonly manifest: Manifest;
  readonly base: string;
  readonly entry: Chunk;
}

const pageTagsOf =
  ({ manifest, base, entry }: Output) =>
  (page: Chunk): Effect.Effect<string, Schema.SchemaError> => {
    const reached = reachedFrom(manifest, (key) => Option.isNone(pageNameOf(key)));
    const here = reached(page);
    const everywhere = reached(entry);
    const url = urlOf(base);
    const styles = pipe(sheetsOf(here), Arr.difference(sheetsOf(everywhere)), Arr.map(url));
    const modules = pipe(
      [page.file, ...importedFiles(manifest, page)],
      Arr.difference([entry.file, ...importedFiles(manifest, entry)]),
      Arr.map(url),
    );
    return Effect.all([stylesheet(styles), modulePreload(modules)], { concurrency: 1 }).pipe(
      Effect.map((tags) => pipe(Arr.flatten(tags), Arr.join(""))),
    );
  };

const templateOf = (
  { manifest, base, entry }: Output,
  sheets: readonly string[],
): Effect.Effect<string, Schema.SchemaError> => {
  const reached = reachedFrom(manifest, (key) => Option.isNone(pageNameOf(key)))(entry);
  const url = urlOf(base);
  return pageTemplate({
    scripts: [url(entry.file)],
    styles: pipe([...sheetsOf(reached), ...sheets], Arr.map(url)),
    preloads: pipe(importedFiles(manifest, entry), Arr.map(url)),
  });
};

const pagesIn = (manifest: Manifest): Readonly<Record<string, Chunk>> =>
  pipe(
    Rec.toEntries(manifest),
    Arr.flatMap(([key, chunk]) =>
      pipe(
        pageNameOf(key),
        Option.map((name) => [name, chunk] as const),
        Option.toArray,
      ),
    ),
    Rec.fromEntries,
  );

/** @internal */
export const templateFromManifest = (
  manifest: Manifest,
  base: string,
  sheets: readonly string[],
): Effect.Effect<ClientOutput, Failure> =>
  Effect.gen(function* pages() {
    const entry = yield* entryOf(manifest);
    const output = { manifest, base, entry };
    const template = yield* templateOf(output, sheets);
    const tags = Rec.map(pagesIn(manifest), pageTagsOf(output));
    const pageTags = yield* Effect.all(tags, { concurrency: 1 });
    const screens = pipe(
      reachedFrom(manifest, () => true)(entry),
      Arr.map(({ file }) => file),
    );
    return { template, pageTags, screens };
  });

const readManifest = (
  outDir: string,
): Effect.Effect<Manifest, Failure, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* read() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.join(outDir, MANIFEST);
    const manifest = yield* fs.readFileString(file).pipe(Effect.flatMap(decodeManifest));
    yield* fs.remove(path.dirname(file), { recursive: true });
    return manifest;
  });

/** @internal */
export const takeTemplate = (
  builder: ViteBuilder,
  declared: Declared,
): Effect.Effect<ClientOutput, Failure, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* take() {
    const path = yield* Path.Path;
    const client = yield* Effect.fromNullishOr(builder.environments[CLIENT]).pipe(
      Effect.mapError(() =>
        BuildError.make({ message: "plover needs Vite's client environment." }),
      ),
    );
    if (!(yield* exists(client.config.root, APP))) {
      return NO_CLIENT;
    }
    yield* Effect.promise(() => builder.build(client));
    const manifest = yield* readManifest(
      path.resolve(client.config.root, client.config.build.outDir),
    );
    const sheets = yield* unnamedSheets(client.config.root, declared);
    return yield* templateFromManifest(manifest, client.config.base, sheets);
  });
