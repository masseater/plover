import { fileURLToPath } from "node:url";

import { openedBrowser } from "@r_masseater/plover-act/open-browser";
import { bake } from "@r_masseater/plover-act/studio";
import type { Baked } from "@r_masseater/plover-act/studio";
import { Array as Arr, Effect, String as Str, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { nodeServices } from "#/node-services.ts";

import { actStock } from "./act-stock.ts";

/** @hime5 plover.acts.test.root */
const ROOT = fileURLToPath(new URL("./broken-acts", import.meta.url));

/** @hime5 plover.acts.test.timeout */
const TIMEOUT = 300_000;

/** @hime5 plover.acts.test.measured-tenths */
const MEASURED_TENTHS = /(?<=a contrast of 1\.)\d/u;

const problemLines = ({ name, problems }: Baked): readonly string[] =>
  pipe(
    problems,
    Arr.map(({ part, what }) => `${name}, ${part}: ${Str.replace(MEASURED_TENTHS, "x")(what)}`),
  );

/** @hime5 plover.acts.test.framed-colors */
const FRAMED_COLORS = /--ds-(?:primary|destructive)/gu;

const framedColors = (baked: readonly Baked[]): readonly string[] =>
  pipe(
    baked,
    Arr.filter(({ name }) => name === "framed"),
    Arr.flatMap(({ css }) => css),
    Arr.flatMap((text) => [...pipe(text, Str.matchAll(FRAMED_COLORS))]),
    Arr.map(([token]) => token),
    Arr.dedupe,
  );

/** @hime5 plover.split-build.acts-test.reasons */
const reasons = Effect.gen(function* baked() {
  const { stock } = yield* actStock(ROOT, `${ROOT}/src/broken.act.ts`);
  const browser = yield* openedBrowser;
  const batch = yield* bake({ browser, stock, mark: "test" });
  return {
    problems: [...pipe(batch.baked, Arr.flatMap(problemLines)), ...batch.strangers],
    framed: framedColors(batch.baked),
  };
}).pipe(Effect.scoped);

test(
  "an act that cannot be read, flashes, or cannot become theme-bound CSS stops with the reason",
  () =>
    expect(pipe(reasons, Effect.provide(nodeServices), Effect.runPromise)).resolves
      .toMatchInlineSnapshot(`
      {
        "framed": [
          "--ds-primary",
          "--ds-destructive",
        ],
        "problems": [
          "blurring, box: Its filter changes during the act. An act moves position, rotation, scale, opacity, color, background color, visibility and stacking order",
          "faint, "Faint": reaches a contrast of 1.x:1 at 1280x800 in light, and needs 3:1",
          "faint, "Faint": reaches a contrast of 1.x:1 at 1280x800 in dark, and needs 3:1",
          "faint, "Faint": reaches a contrast of 1.x:1 at 390x844 in light, and needs 4.5:1",
          "faint, "Faint": reaches a contrast of 1.x:1 at 390x844 in dark, and needs 4.5:1",
          "nocturnal, act: Its CSS asks for (prefers-color-scheme: dark) and (min-width: 1px), and an act can ask only for the size of the screen. Colors of the theme follow light and dark by themselves",
          "outside, "A sentence that is far too long to fit on one line of any phone in the world": is 20% outside the screen at 1280x800 in light",
          "outside, "A sentence that is far too long to fit on one line of any phone in the world": is 20% outside the screen at 1280x800 in dark",
          "outside, "A sentence that is far too long to fit on one line of any phone in the world": is 50% outside the screen at 390x844 in light",
          "outside, "A sentence that is far too long to fit on one line of any phone in the world": is 50% outside the screen at 390x844 in dark",
          "painted, box: The inside of canvas cannot be read. Build the picture from elements moved by CSS or JavaScript",
          "passing, act: Its CSS asks for (hover: hover), and an act can ask only for the size of the screen. Colors of the theme follow light and dark by themselves",
          "passing, act: Its CSS asks for (prefers-reduced-motion: reduce), and an act can ask only for the size of the screen. Colors of the theme follow light and dark by themselves",
          "strange, box: Its background-color uses #e4007f, which is not a color of the theme. Write var(--ds-...) or color-mix(in oklab, ...) of two of them",
          "strobing, the whole screen: flashes 5 times within one second, and at most 3 are allowed",
          "widening, box: Its place or size in the layout changes during the act, which lays out the page on every frame. Move it with translate and scale",
          "stranger",
        ],
      }
    `),
  TIMEOUT,
);
