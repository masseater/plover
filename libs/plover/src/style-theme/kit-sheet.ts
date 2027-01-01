import { Array as Arr, Effect, FileSystem, Path } from "effect";

/** @hime5 plover.kit-sheet.files */
const FILES = [
  new URL("../kit-sheet/base.css", import.meta.url),
  new URL("../kit-sheet/surface.css", import.meta.url),
  new URL("../kit-sheet/layout.css", import.meta.url),
  new URL("../kit-sheet/text.css", import.meta.url),
  new URL("../kit-sheet/prose.css", import.meta.url),
  new URL("../kit-sheet/table.css", import.meta.url),
  new URL("../kit-sheet/callout.css", import.meta.url),
  new URL("../kit-sheet/controls.css", import.meta.url),
  new URL("../kit-sheet/forms.css", import.meta.url),
  new URL("../kit-sheet/overlays.css", import.meta.url),
  new URL("../kit-sheet/collections.css", import.meta.url),
  new URL("../kit-sheet/calendar.css", import.meta.url),
  new URL("../kit-sheet/plot.css", import.meta.url),
  new URL("../kit-sheet/stage.css", import.meta.url),
  new URL("../kit-sheet/frame.css", import.meta.url),
  new URL("../kit-sheet/reading.css", import.meta.url),
  new URL("../kit-sheet/scene.css", import.meta.url),
  new URL("../kit-sheet/diagram.css", import.meta.url),
  new URL("../kit-sheet/sidebar.css", import.meta.url),
  new URL("../kit-sheet/timeline.css", import.meta.url),
  new URL("../kit-sheet/chrome.css", import.meta.url),
  new URL("../kit-sheet/chat.css", import.meta.url),
  new URL("../kit-sheet/act.css", import.meta.url),
  new URL("../kit-sheet/cues.css", import.meta.url),
  new URL("../kit-sheet/motion.css", import.meta.url),
  new URL("../kit-sheet/utilities.css", import.meta.url),
  new URL("../kit-sheet/forced-colors.css", import.meta.url),
];

/** @internal */
export const kitSheet: Effect.Effect<string, never, FileSystem.FileSystem | Path.Path> = Effect.gen(
  function* sheet() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const parts = yield* Effect.forEach(
      FILES,
      (file) => path.fromFileUrl(file).pipe(Effect.flatMap((name) => fs.readFileString(name))),
      { concurrency: "unbounded" },
    );
    return Arr.join(parts, "\n");
  },
).pipe(Effect.orDie);
