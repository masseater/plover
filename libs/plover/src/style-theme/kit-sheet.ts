import { Array as Arr, Effect, FileSystem, Path } from "effect";

import { PACKAGE_URL } from "#/package-url.ts";

/** @hime5 plover.kit-sheet.directory */
const DIRECTORY = new URL("./src/kit-sheet/", PACKAGE_URL);

/** @hime5 plover.kit-sheet.files */
const FILES = [
  "base.css",
  "surface.css",
  "layout.css",
  "text.css",
  "prose.css",
  "table.css",
  "callout.css",
  "controls.css",
  "forms.css",
  "overlays.css",
  "collections.css",
  "calendar.css",
  "plot.css",
  "stage.css",
  "frame.css",
  "reading.css",
  "scene.css",
  "diagram.css",
  "sidebar.css",
  "timeline.css",
  "chrome.css",
  "chat.css",
  "act.css",
  "cues.css",
  "motion.css",
  "utilities.css",
  "forced-colors.css",
];

/** @internal */
export const kitSheet: Effect.Effect<string, never, FileSystem.FileSystem | Path.Path> = Effect.gen(
  function* sheet() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* path.fromFileUrl(DIRECTORY);
    const parts = yield* Effect.forEach(
      FILES,
      (file) => fs.readFileString(path.join(directory, file)),
      { concurrency: "unbounded" },
    );
    return Arr.join(parts, "\n");
  },
).pipe(Effect.orDie);
