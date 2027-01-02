import { prefixRegex } from "@rolldown/pluginutils";
import { Effect, MutableHashMap, Option, String as Str, pipe } from "effect";
import type { Result } from "effect";
import type { Plugin } from "vite-plus";

import type { Declared } from "#/declare-site/index.ts";
import { run } from "#/run-build/index.ts";

import { shippedOf } from "./act-shipped.ts";
import type { Shipped } from "./act-shipped.ts";

/** @hime5 plover.acts.sheet */
const SHEET = { start: "virtual:plover/acts", end: ".css" };

/** @hime5 plover.acts.resolved-sheet */
const RESOLVED_SHEET = `\0${SHEET.start}`;

/** @hime5 plover.acts.act-file */
const ACT_FILE = "**/*.act.ts";

const sheetIdOf = (file: string): string => `${SHEET.start}${file}${SHEET.end}`;

const actIdOf = (sheet: string): string =>
  pipe(sheet, Str.slice(RESOLVED_SHEET.length, -SHEET.end.length));

/** @hime5 plover.acts.loading */
interface Loading {
  readonly environment: { readonly config: { readonly root: string } };
  readonly error: (message: string) => never;
}

/** @hime5 plover.acts.known */
type Known = MutableHashMap.MutableHashMap<string, Promise<Result.Result<Shipped, string>>>;

/** @hime5 plover.acts.load */
type Load = (loading: Loading, file: string, part: keyof Shipped) => Promise<string>;

const loader = (declared: Declared): Load => {
  const known: Known = MutableHashMap.empty();
  const made = (root: string, file: string): Promise<Result.Result<Shipped, string>> =>
    pipe(
      MutableHashMap.get(known, file),
      Option.getOrElse(() => {
        const shipped = run(shippedOf({ root, file, declared }, sheetIdOf(file)));
        MutableHashMap.set(known, file, shipped);
        return shipped;
      }),
    );
  return (loading, file, part) =>
    run(
      Effect.promise(() => made(loading.environment.config.root, file)).pipe(
        Effect.flatMap(Effect.fromResult),
        Effect.match({
          onFailure: (message) => loading.error(message),
          onSuccess: (shipped) => shipped[part],
        }),
      ),
    );
};

/** @internal */
export const acts = (declared: Declared): readonly Plugin[] => {
  const load = loader(declared);
  return [
    {
      name: "plover:acts",
      apply: "build",
      enforce: "pre",
      sharedDuringBuild: true,
      load: {
        filter: { id: { include: ACT_FILE, exclude: "**/node_modules/**" } },
        handler(id): Promise<string> {
          return load(this, id, "code");
        },
      },
    },
    {
      name: "plover:act-sheets",
      apply: "build",
      sharedDuringBuild: true,
      resolveId: {
        filter: { id: [prefixRegex(SHEET.start)] },
        handler: (id): string => `\0${id}`,
      },
      load: {
        filter: { id: [prefixRegex(RESOLVED_SHEET)] },
        handler(id): Promise<string> {
          return load(this, actIdOf(id), "css");
        },
      },
    },
  ];
};
