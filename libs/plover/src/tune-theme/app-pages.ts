import { pagePath } from "@r_masseater/plover-model/app-definition";
import { Array as Arr, Effect, FileSystem, Option, Path, String as Str, pipe } from "effect";
import type { PlatformError, Scope } from "effect";

import type { Files } from "#/build-files/index.ts";
import { visitedPages } from "#/sample-pages.ts";
import { servedApp } from "#/serve-built-app/index.ts";

import { stillPage } from "./snapshot.ts";

/** @hime5 plover.tune-theme.html-type */
const HTML_TYPE = "text/html";

/** @hime5 plover.tune-theme.wildcard */
const WILDCARD = "*";

/** @hime5 plover.tune-theme.page-prefix */
const PAGE_PREFIX = "page-";

/** @hime5 plover.tune-theme.shown-route */
interface ShownRoute {
  readonly path: string;
}

/** @hime5 plover.tune-theme.shown-app */
interface ShownApp {
  readonly routes: readonly ShownRoute[];
  readonly prerendered: readonly string[];
}

/** @hime5 plover.tune-theme.shown-page */
interface ShownPage {
  readonly name: string;
  readonly file: string;
}

const pathsOf = (app: ShownApp, seed: number): readonly string[] => {
  const routes = pipe(
    app.routes,
    Arr.map(({ path }) => path),
    Arr.filter((path) => !pipe(path, Str.includes(WILDCARD))),
  );
  return visitedPages(routes, seed)(app.prerendered);
};

const fileOf = (index: number): string => `${PAGE_PREFIX}${index}.html`;

/** @internal */
export const stillPages = (
  options: Readonly<{ root: string; out: string; base: string; app: ShownApp; seed: number }>,
): Effect.Effect<readonly ShownPage[], PlatformError.PlatformError, Files | Scope.Scope> =>
  Effect.gen(function* stills() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const miniflare = yield* servedApp({ root: options.root }, options.base);
    const url = yield* Effect.promise(() => miniflare.ready);
    const served = pagePath(options.base);
    const read = (page: string): Effect.Effect<Option.Option<string>> =>
      Effect.gen(function* fetched() {
        const response = yield* Effect.promise(() =>
          miniflare.dispatchFetch(new URL(served(page), url)),
        );
        const type = response.headers.get("content-type") ?? "";
        const text = yield* Effect.promise(() => response.text());
        const isPage = response.ok && pipe(type, Str.startsWith(HTML_TYPE));
        return Option.liftPredicate(text, () => isPage);
      });
    const shot = (
      page: string,
      index: number,
    ): Effect.Effect<Option.Option<ShownPage>, PlatformError.PlatformError> =>
      Effect.gen(function* written() {
        const html = yield* read(page);
        if (Option.isNone(html)) {
          yield* Effect.logWarning(`The theme tuner leaves out ${page}, which answered no page.`);
          return Option.none();
        }
        const file = fileOf(index);
        const still = stillPage(html.value, options.base);
        yield* fs.writeFileString(path.join(options.out, file), still);
        return Option.some({ name: page, file });
      });
    const paths = pathsOf(options.app, options.seed);
    const shown = yield* Effect.all(pipe(paths, Arr.map(shot)), { concurrency: 1 });
    return Arr.getSomes(shown);
  });
