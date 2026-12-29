import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Path,
  Record as Rec,
  Schema,
  pipe,
} from "effect";
import type { ViteBuilder } from "vite-plus";

import { APP, CLIENT_ENTRY, THEME_SHEET_URL, exists } from "#/app-files/index.ts";
import { BuildError } from "#/build-error/index.ts";
import { CLIENT } from "#/build-files/index.ts";
import { unnamedSheets } from "#/style-theme/index.ts";

import { literal } from "./codegen.ts";
import type { Code } from "./codegen.ts";
import type { Failure } from "./source-context.ts";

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
interface ClientOutput {
  readonly template: string;
  readonly screens: readonly string[];
}

/**
 * @hime5 plover.page-template.no-pages
 * @internal
 */
export const NO_PAGES = "";

/** @hime5 plover.page-template.no-client */
const NO_CLIENT: ClientOutput = { template: NO_PAGES, screens: [] };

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

const reachedFrom = (manifest: Manifest, entry: Chunk): readonly Chunk[] => {
  const found = new Set<Chunk>([entry]);
  for (const chunk of found) {
    for (const key of [...filesOf(chunk.imports), ...filesOf(chunk.dynamicImports)]) {
      const next = Rec.get(manifest, key);
      if (Option.isSome(next)) {
        found.add(next.value);
      }
    }
  }
  return Arr.fromIterable(found);
};

const templateOfEntry =
  (manifest: Manifest, base: string, sheets: readonly string[]) =>
  (entry: Chunk): Effect.Effect<ClientOutput, Failure> => {
    const url = urlOf(base);
    const reached = reachedFrom(manifest, entry);
    const own = pipe(
      reached,
      Arr.flatMap(({ css }) => filesOf(css)),
      Arr.dedupe,
    );
    const styles = pipe([...own, ...sheets], Arr.map(url));
    const preloads = pipe(importedFiles(manifest, entry), Arr.map(url));
    return pageTemplate({ scripts: [url(entry.file)], styles, preloads }).pipe(
      Effect.map((template) => ({
        template,
        screens: pipe(
          reached,
          Arr.map(({ file }) => file),
        ),
      })),
    );
  };

const templateFromManifest = (
  manifest: Manifest,
  base: string,
  sheets: readonly string[],
): Effect.Effect<ClientOutput, Failure> =>
  entryOf(manifest).pipe(Effect.flatMap(templateOfEntry(manifest, base, sheets)));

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
    const sheets = yield* unnamedSheets(client.config.root);
    return yield* templateFromManifest(manifest, client.config.base, sheets);
  });
