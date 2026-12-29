import { prefixRegex } from "@rolldown/pluginutils";
import { Effect, FileSystem, Option, Path, String as Str, pipe } from "effect";
import type { Plugin } from "vite-plus";

import { APP, PAGE_ID, rootFile } from "#/app-files/index.ts";
import { CLIENT } from "#/build-files/index.ts";
import { run } from "#/run-build/index.ts";

import {
  onlyReexports,
  pageImportOf,
  pageModule,
  withBundledPages,
  withFetchedPages,
} from "./split-source.ts";
import type { Written } from "./split-source.ts";

/** @hime5 plover.split-pages.resolved */
const RESOLVED = `\0${PAGE_ID}`;

/** @hime5 plover.split-pages.no-map */
const NO_MAP = { mappings: "" } as const;

/** @hime5 plover.split-pages.barrel */
interface Barrel {
  readonly code: string;
  readonly map: typeof NO_MAP;
  readonly moduleSideEffects: boolean;
}

/** @hime5 plover.split-pages.resolve */
type Resolve = (source: string, importer: string) => Promise<Readonly<{ id: string }> | null>;

/** @hime5 plover.split-pages.app-source */
interface AppSource {
  readonly root: string;
  readonly id: string;
  readonly code: string;
}

const rewriterIn = (environment: string): typeof withFetchedPages => {
  if (environment === CLIENT) {
    return withFetchedPages;
  }
  return withBundledPages;
};

const appWritten = (environment: string, { root, id, code }: AppSource): Promise<Written | null> =>
  run(
    Effect.gen(function* splitApp() {
      const path = yield* Path.Path;
      if (id !== rootFile(root, APP)(path)) {
        return Option.none();
      }
      return yield* rewriterIn(environment)(id, code);
    }).pipe(Effect.map(Option.getOrNull)),
  );

const pageLoaded = (root: string, page: string, resolve: Resolve): Promise<string> =>
  run(
    Effect.gen(function* loaded() {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const file = rootFile(root, APP)(path);
      const code = yield* fs.readFileString(file);
      const found = yield* pageImportOf(file, code, page);
      const { exported, source } = yield* Effect.fromOption(found);
      const resolved = yield* Effect.promise(() => resolve(source, file));
      const id = pipe(
        Option.fromNullishOr(resolved),
        Option.match({ onNone: () => source, onSome: (known) => known.id }),
      );
      return yield* pageModule(exported, id);
    }),
  );

const barrelMarked = (file: string, code: string): Promise<Barrel | null> =>
  run(
    onlyReexports(file, code).pipe(
      Effect.map((pure) =>
        pipe(
          Option.some({ code, map: NO_MAP, moduleSideEffects: false }),
          Option.filter(() => pure),
          Option.getOrNull,
        ),
      ),
    ),
  );

/** @internal */
export const splitPages = (): readonly Plugin[] => [
  {
    name: "plover:split-pages",
    apply: "build",
    resolveId: {
      filter: { id: [prefixRegex(PAGE_ID)] },
      handler: (id): string => `\0${id}`,
    },
    load: {
      filter: { id: [prefixRegex(RESOLVED)] },
      handler(id): Promise<string> {
        const page = pipe(id, Str.slice(RESOLVED.length));
        return pageLoaded(this.environment.config.root, page, (source, importer) =>
          this.resolve(source, importer),
        );
      },
    },
    transform: {
      filter: { id: `**/${APP}` },
      handler(code, id): Promise<Written | null> {
        const { name, config } = this.environment;
        return appWritten(name, { root: config.root, id, code });
      },
    },
  },
  {
    name: "plover:pure-barrels",
    apply: "build",
    enforce: "pre",
    transform: {
      filter: {
        id: { include: "**/src/**/*.ts", exclude: "**/node_modules/**" },
      },
      handler: (code, id): Promise<Barrel | null> => barrelMarked(id, code),
    },
  },
];
