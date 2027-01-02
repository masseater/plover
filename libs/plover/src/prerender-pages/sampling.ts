import { pagePath } from "@r_masseater/plover-model/app-definition";
import { AppGraph } from "@r_masseater/plover-model/app-graph";
import { trimSlashes } from "@r_masseater/quinvaro";
import { Array as Arr, Effect, Option, Predicate, Schema, String as Str, pipe } from "effect";
import type { Plugin, ResolvedConfig } from "vite-plus";

import { sampleKeyOf, sampledPages } from "#/sample-pages/index.ts";

/** @hime5 plover.sampling.plugin */
const SAMPLE_PLUGIN = "plover:sample";

/**
 * @hime5 plover.sampling.sample
 * @internal
 */
export interface Sample {
  readonly seed: number;
}

/** @internal */
export const sampleBuild = (seed: number): Plugin<Sample> => ({
  name: SAMPLE_PLUGIN,
  api: { seed },
});

const isSample: Predicate.Refinement<unknown, Sample> = (api): api is Sample =>
  Predicate.hasProperty(api, "seed") && Predicate.isNumber(api.seed);

/** @internal */
export type BuildPlugins = ResolvedConfig["plugins"];

const sampleSeedIn = (plugins: BuildPlugins): Option.Option<number> =>
  pipe(
    plugins,
    Arr.findFirst((plugin) => plugin.name === SAMPLE_PLUGIN),
    Option.flatMap((plugin) => Option.liftPredicate(plugin.api, isSample)),
    Option.map(({ seed }) => seed),
  );

/**
 * @hime5 plover.sampling.sampling
 * @internal
 */
export interface Sampling {
  readonly keyOf: (page: string) => string;
  readonly roots: (pages: readonly string[]) => readonly string[];
}

/** @hime5 plover.sampling.every-page */
const EVERY_PAGE: Sampling = { keyOf: (page) => page, roots: (pages) => pages };

const routePathOf =
  (base: string) =>
  (page: string): string => {
    if (page === base) {
      return "/";
    }
    return Str.slice(trimSlashes({ trailing: true })(base).length)(page);
  };

const decodeGraph = Schema.decodeUnknownEffect(AppGraph);

/** @internal */
export const samplingOf = (
  base: string,
  graph: unknown,
  plugins: BuildPlugins,
): Effect.Effect<Sampling, Schema.SchemaError> =>
  Option.match(sampleSeedIn(plugins), {
    onNone: () => Effect.succeed(EVERY_PAGE),
    onSome: (found) =>
      decodeGraph(graph).pipe(
        Effect.map(({ apps }) => {
          const routes = pipe(
            apps,
            Arr.flatMap((app) => app.routes),
            Arr.map(({ path }) => path),
          );
          const local = routePathOf(base);
          return {
            keyOf: (page) => sampleKeyOf(routes)(local(page)),
            roots: (pages) =>
              pipe(pages, Arr.map(local), sampledPages(routes, found), Arr.map(pagePath(base))),
          };
        }),
      ),
  });
