import { NODE_MODULES_DIRECTORY } from "@r_masseater/glossary";
import { Setup } from "@r_masseater/plover-ui/theme-tuner/spec.ts";
import type { TunerSetup } from "@r_masseater/plover-ui/theme-tuner/spec.ts";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Path,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError } from "effect";
import { build } from "vite-plus";

import { APP_SHEET } from "./snapshot.ts";

/** @hime5 plover.tune-theme.work-folder */
const WORK_FOLDER = ".plover-tune-theme";

/** @hime5 plover.tune-theme.tuner-pages */
const TUNER_PAGES = [
  { name: "index", page: "tuner" },
  { name: "specimen", page: "specimen" },
  { name: "swatches", page: "swatches" },
] as const;

/** @hime5 plover.tune-theme.search-text */
const SEARCH_TEXT =
  "A theme tuner for a plover app. Move sliders and pick options to change its colors, corner radius, density and fonts, and see the app's parts and pages repaint in light and dark side by side. A theme editor or design token playground.";

/** @hime5 plover.tune-theme.setup-json */
const SetupJson = Schema.fromJsonString(Setup);

const documentOf = (page: string, setup: string): string =>
  Arr.join(
    [
      "<!doctype html>",
      '<html lang="en">',
      "<head>",
      '<meta charset="utf-8" />',
      '<meta name="viewport" content="width=device-width, initial-scale=1" />',
      "<title>Theme tuner</title>",
      `<meta name="claude:search" content="${SEARCH_TEXT}" />`,
      `<link rel="stylesheet" href="${APP_SHEET}" vite-ignore />`,
      "</head>",
      `<body data-page="${page}">`,
      '<div id="plover-tuner"></div>',
      `<script type="application/json" id="plover-tuner-setup">${setup}</script>`,
      '<script type="module">',
      'import { startThemeTuner } from "@r_masseater/plover/theme-tuner";',
      "startThemeTuner();",
      "</script>",
      "</body>",
      "</html>",
    ],
    "\n",
  );

/** @hime5 plover.tune-theme.tagged-error */
const taggedError = Schema.TaggedError;

/** @internal */
export class TunerBuildFailed extends taggedError<
  TunerBuildFailed,
  { readonly brand: unique symbol }
>()("TunerBuildFailed", { message: Schema.String }) {}

/** @internal */
export const builtTuner = (
  root: string,
  out: string,
  setup: TunerSetup,
): Effect.Effect<
  void,
  PlatformError.PlatformError | Schema.SchemaError | TunerBuildFailed,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* built() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const work = path.join(root, NODE_MODULES_DIRECTORY, WORK_FOLDER);
    yield* fs.remove(work, { recursive: true, force: true });
    yield* fs.makeDirectory(work, { recursive: true });
    const json = yield* Schema.encodeEffect(SetupJson)(setup);
    const safe = pipe(json, Str.replaceAll("<", String.raw`\u003c`));
    const inputs = yield* Effect.forEach(
      TUNER_PAGES,
      ({ name, page }) => {
        const file = path.join(work, `${name}.html`);
        return fs
          .writeFileString(file, documentOf(page, safe))
          .pipe(Effect.as([name, file] as const));
      },
      { concurrency: "unbounded" },
    );
    yield* Effect.tryPromise({
      try: () =>
        build({
          root: work,
          base: "./",
          configFile: false,
          logLevel: "warn",
          build: {
            outDir: out,
            emptyOutDir: false,
            rolldownOptions: { input: Rec.fromEntries(inputs) },
          },
        }),
      catch: (cause) => TunerBuildFailed.make({ message: String(cause) }),
    });
  });
