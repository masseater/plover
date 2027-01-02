import type { Stock } from "@r_masseater/plover-act/studio";
import { Array as Arr, Effect, FileSystem, Option, Path, String as Str, pipe } from "effect";
import type { Schema } from "effect";
import { build } from "vite-plus";
import type { Plugin } from "vite-plus";
import type { OutputAsset, OutputChunk, PreRenderedAsset } from "vite/rolldown";

import { THEME_SHEET } from "#/app-files/index.ts";
import { BuildError } from "#/build-error/index.ts";
import { ploverRoots } from "#/check-source/index.ts";
import { jsonOf, siteOf } from "#/declare-site/index.ts";
import type { Declared } from "#/declare-site/index.ts";
import { themeSheet } from "#/style-theme/index.ts";
import { REPLAY } from "#/write-modules/index.ts";

/**
 * @hime5 plover.act-stock.act-stock
 * @internal
 */
export interface ActStock {
  readonly stock: Stock;
  readonly files: () => readonly string[];
  readonly sources: ReadonlyMap<string, string>;
}

/** @hime5 plover.act-stock.names */
const NAMES = { theme: "theme", acts: "acts", replay: "replay", sheet: "acts/act.css" };

/** @hime5 plover.act-stock.public-directory */
const PUBLIC_DIRECTORY = "public";

/** @hime5 plover.act-stock.packages */
const PACKAGES = "/node_modules/";

/** @hime5 plover.act-stock.output */
type Output = OutputAsset | OutputChunk;

/** @hime5 plover.act-stock.seen */
type Seen = (file: string) => void;

const watching = (seen: Seen): Plugin => ({
  name: "plover:act-files",
  generateBundle(): void {
    for (const id of this.getModuleIds()) {
      const [file] = Str.split("?")(id);
      if (Str.startsWith("/")(file)) {
        seen(file);
      }
    }
  },
});

const assetNameOf = ({ names, originalFileNames }: PreRenderedAsset): string => {
  const [name = ""] = names;
  const [original = name] = originalFileNames;
  if (Str.startsWith(NAMES.theme)(name) && Str.endsWith(".css")(name)) {
    return `${NAMES.theme}.css`;
  }
  if (Str.endsWith(".css")(name)) {
    return NAMES.sheet;
  }
  if (Str.startsWith("..")(original)) {
    return "assets/[name]-[hash][extname]";
  }
  return original;
};

/**
 * @hime5 plover.act-stock.act-source
 * @internal
 */
export interface ActSource {
  readonly root: string;
  readonly file: string;
  readonly declared: Declared;
}

/** @internal */
export const themeText = (
  declared: Declared,
): Effect.Effect<string, BuildError | Schema.SchemaError> =>
  siteOf(declared).pipe(Effect.flatMap(({ theme }) => jsonOf(theme)));

const outputsOf = (
  { root, file, declared }: ActSource,
  seen: Seen,
): Effect.Effect<readonly Output[], BuildError> =>
  Effect.tryPromise({
    try: () =>
      build({
        root,
        configFile: false,
        logLevel: "silent",
        publicDir: false,
        plugins: [themeSheet(declared), watching(seen)],
        build: {
          write: false,
          minify: false,
          assetsInlineLimit: 0,
          modulePreload: false,
          rolldownOptions: {
            input: { [NAMES.replay]: REPLAY, [NAMES.acts]: file, [NAMES.theme]: THEME_SHEET },
            preserveEntrySignatures: "strict",
            output: { entryFileNames: "[name].js", assetFileNames: assetNameOf },
          },
        },
      }),
    catch: (cause) =>
      BuildError.make({ message: `plover could not bundle the act ${file}: ${String(cause)}` }),
  }).pipe(
    Effect.map((built) =>
      pipe(
        Arr.ensure(built),
        Arr.flatMap((result): readonly Output[] => {
          if ("output" in result) {
            return result.output;
          }
          return [];
        }),
      ),
    ),
  );

const bytesOf = (output: Output): Uint8Array => {
  if (output.type === "chunk") {
    return new TextEncoder().encode(output.code);
  }
  if (typeof output.source === "string") {
    return new TextEncoder().encode(output.source);
  }
  return output.source;
};

const urlOf = ({ fileName }: Output): string => `/${fileName}`;

const originalsOf = (output: Output): readonly string[] => {
  if (output.type === "chunk") {
    return [];
  }
  return output.originalFileNames;
};

const isOwn =
  (plover: readonly string[]) =>
  (file: string): boolean =>
    !Str.includes(PACKAGES)(file) &&
    !pipe(
      plover,
      Arr.some((own) => Str.startsWith(own)(file)),
    );

/** @internal */
export const actStock = Effect.fnUntraced(function* actStock(
  source: ActSource,
): Effect.fn.Return<ActStock, BuildError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { root } = source;
  const plover = yield* ploverRoots;
  const watched = new Set<string>();
  const whole = (found: string): string => path.resolve(root, found);
  const outputs = yield* outputsOf(source, (found) => {
    watched.add(found);
  });
  const built = new Map(
    pipe(
      outputs,
      Arr.map((output) => [urlOf(output), bytesOf(output)] as const),
    ),
  );
  const published = (url: string): Effect.Effect<Option.Option<Uint8Array>> => {
    const found = path.join(root, PUBLIC_DIRECTORY, url);
    return fs.readFile(found).pipe(
      Effect.tap(() => Effect.sync(() => watched.add(found))),
      Effect.asSome,
      Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone),
      Effect.orDie,
    );
  };
  return {
    stock: {
      file: (url) =>
        Option.match(Option.fromUndefinedOr(built.get(url)), {
          onNone: () => published(url),
          onSome: (bytes) => Effect.succeedSome(bytes),
        }),
    },
    files: () =>
      pipe(Arr.fromIterable(watched), Arr.map(whole), Arr.filter(isOwn(plover)), Arr.dedupe),
    sources: new Map(
      pipe(
        outputs,
        Arr.flatMap((output) =>
          pipe(
            originalsOf(output),
            Arr.map((original) => [urlOf(output), path.resolve(root, original)] as const),
          ),
        ),
      ),
    ),
  };
});
