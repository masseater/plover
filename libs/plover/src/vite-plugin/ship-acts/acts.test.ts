import { fileURLToPath } from "node:url";

import { openedBrowser } from "@r_masseater/plover-act/open-browser";
import { bake } from "@r_masseater/plover-act/studio";
import type { Baked } from "@r_masseater/plover-act/studio";
import { Array as Arr, Effect, Option, Record as Rec, String as Str, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { nodeServices } from "#/node-files/index.ts";
import { defineTheme, palettesFromSeed } from "#/theme.ts";

import { actStock } from "./act-stock.ts";
import * as brokenActs from "./broken.test.worklet.ts";

/** @hime5 plover.acts.test.root */
const ROOT = fileURLToPath(new URL("./", import.meta.url));

/** @hime5 plover.acts.test.broken-act */
const BROKEN_ACT = fileURLToPath(new URL("./broken.test.worklet.ts", import.meta.url));

/** @hime5 plover.acts.test.hue */
const HUE = 260;

/** @hime5 plover.acts.test.theme */
const THEME = defineTheme({
  colorScheme: "light dark",
  ...palettesFromSeed({ primaryHue: HUE }),
  fonts: { body: "noto-sans-jp", display: "noto-sans-jp" },
});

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

/** @hime5 plover.acts.test.lines */
const LINES = /(?:text-decoration|outline(?:-offset)?): (?!none)[^;]+/gu;

/** @hime5 plover.acts.test.lined */
const LINED: ReadonlySet<string> = new Set(["linedAbove", "spaced"]);

const linesDrawn = (baked: readonly Baked[]): string =>
  pipe(
    baked,
    Arr.filter(({ name }) => LINED.has(name)),
    Arr.flatMap(({ name, css }) =>
      pipe(
        css,
        Arr.flatMap((text) => [...pipe(text, Str.matchAll(LINES))]),
        Arr.map(([line]) => `${name}, ${line}`),
      ),
    ),
    Arr.dedupe,
    Arr.join("; "),
  );

const movedActs = (baked: readonly Baked[]): string =>
  pipe(
    baked,
    Arr.filter(({ css }) => pipe(css, Arr.some(Str.includes("@keyframes")))),
    Arr.map(({ name }) => name),
    Arr.join(", "),
  );

/** @hime5 plover.acts.test.last-place */
const LAST_PLACE = /(?<=100% \{ )translate: [^;]+/u;

const lastPlaceOf = (baked: readonly Baked[], ...acts: readonly string[]): string =>
  pipe(
    baked,
    Arr.filter(({ name }) => Arr.contains(acts, name)),
    Arr.flatMap(({ css }) => css),
    Arr.flatMap((text) => Option.toArray(Str.match(LAST_PLACE)(text))),
    Arr.map(([place]) => place),
    Arr.join(", "),
  );

/** @hime5 plover.split-build.acts-test.reasons */
const reasons = Effect.gen(function* baked() {
  const { stock } = yield* actStock({
    root: ROOT,
    file: BROKEN_ACT,
    declared: Option.some({ name: "broken-acts", theme: THEME, visibility: "owner" }),
  });
  const browser = yield* openedBrowser;
  const batch = yield* bake({ browser, stock, mark: "test" });
  const names = pipe(
    batch.baked,
    Arr.map(({ name }) => name),
  );
  const unread = Arr.difference(Rec.keys({ ...brokenActs }), [...names, ...batch.strangers]);
  return {
    problems: [...pipe(batch.baked, Arr.flatMap(problemLines)), ...batch.strangers, ...unread],
    framed: framedColors(batch.baked),
    lines: linesDrawn(batch.baked),
    moved: movedActs(batch.baked),
    chased: lastPlaceOf(batch.baked, "chasing"),
    halted: lastPlaceOf(batch.baked, "halted", "lengthened"),
    revived: lastPlaceOf(batch.baked, "revived"),
  };
}).pipe(Effect.scoped);

test(
  "an act that cannot be read, flashes, or cannot become theme-bound CSS stops with the reason",
  () =>
    expect(pipe(reasons, Effect.provide(nodeServices), Effect.runPromise)).resolves
      .toMatchInlineSnapshot(`
      {
        "chased": "translate: 153.498% 0px",
        "framed": [
          "--ds-primary",
          "--ds-destructive",
        ],
        "halted": "translate: 24.5cqw 0px, translate: 15cqw 0px",
        "lines": "linedAbove, text-decoration: underline solid auto var(--ds-fg); spaced, outline: 4px solid var(--ds-destructive); spaced, outline-offset: 10px",
        "moved": "blanked, chasing, counted, counting, entered, fading, forked, halted, lengthened, nested, relayed, replayed, retold, revived, strobing, swung, wiping",
        "problems": [
          "blanked, box counted blanked: The content of its pseudo-element changes during the act. Put the words or shapes in view, and switch their visibility instead",
          "blurring, box: Its filter changes during the act. An act moves position, rotation, scale, opacity, color, background color, visibility and stacking order",
          "counting, box counted: The content of its pseudo-element changes during the act. Put the words or shapes in view, and switch their visibility instead",
          "faint, "Faint": reaches a contrast of 1.x:1 at 1280x800 in light, and needs 3:1",
          "faint, "Faint": reaches a contrast of 1.x:1 at 1280x800 in dark, and needs 3:1",
          "faint, "Faint": reaches a contrast of 1.x:1 at 390x844 in light, and needs 4.5:1",
          "faint, "Faint": reaches a contrast of 1.x:1 at 390x844 in dark, and needs 4.5:1",
          "forked, yard: Its filter changes during the act. An act moves position, rotation, scale, opacity, color, background color, visibility and stacking order",
          "hollow, box hollow: The rule of its pseudo-element no longer matches once an element takes its place, as with :empty or :last-child. Put the words or shapes in view",
          "inheriting, act: Its CSS asks for (prefers-color-scheme: dark), and an act can ask only for the size of the screen. Colors of the theme follow light and dark by themselves",
          "linedTwice, b: Several elements around its words underline them, and an act draws one line",
          "moonlit, act: Its CSS asks for (prefers-color-scheme: dark), and an act can ask only for the size of the screen. Colors of the theme follow light and dark by themselves",
          "nocturnal, act: Its CSS asks for (prefers-color-scheme: dark) and (min-width: 1px), and an act can ask only for the size of the screen. Colors of the theme follow light and dark by themselves",
          "outside, "A sentence that is far too long to fit on one line of any phone in the world": is 20% outside the screen at 1280x800 in light",
          "outside, "A sentence that is far too long to fit on one line of any phone in the world": is 20% outside the screen at 1280x800 in dark",
          "outside, "A sentence that is far too long to fit on one line of any phone in the world": is 50% outside the screen at 390x844 in light",
          "outside, "A sentence that is far too long to fit on one line of any phone in the world": is 50% outside the screen at 390x844 in dark",
          "painted, box: The inside of canvas cannot be read. Build the picture from elements moved by CSS or JavaScript",
          "passing, act: Its CSS asks for (hover: hover), and an act can ask only for the size of the screen. Colors of the theme follow light and dark by themselves",
          "passing, act: Its CSS asks for (prefers-reduced-motion: reduce), and an act can ask only for the size of the screen. Colors of the theme follow light and dark by themselves",
          "pressed, box: Its place or size in the layout changes during the act, which lays out the page on every frame. Move it with translate and scale",
          "pulsing, act: Its CSS asks for (prefers-contrast: more), and an act can ask only for the size of the screen. Colors of the theme follow light and dark by themselves",
          "relayed, yard: Its filter changes during the act. An act moves position, rotation, scale, opacity, color, background color, visibility and stacking order",
          "ringed, box: Its outline-width changes during the act. An act moves position, rotation, scale, opacity, color, background color, visibility and stacking order",
          "ringed, box: Its outline-style changes during the act. An act moves position, rotation, scale, opacity, color, background color, visibility and stacking order",
          "sprouting, act: A ::before appears during the act. Give it its content from the start, and change its opacity or visibility instead",
          "strange, box: Its background-color uses #e4007f, which is not a color of the theme. Write var(--ds-...) or color-mix(in oklab, ...) of two of them",
          "stressed, em: Its text-decoration-line changes during the act. An act moves position, rotation, scale, opacity, color, background color, visibility and stacking order",
          "strobing, the whole screen: flashes 5 times within one second, and at most 3 are allowed",
          "turning, box dotted: The content of its pseudo-element changes during the act. Put the words or shapes in view, and switch their visibility instead",
          "underlined, word: Its text-decoration-line changes during the act. An act moves position, rotation, scale, opacity, color, background color, visibility and stacking order",
          "widening, box: Its place or size in the layout changes during the act, which lays out the page on every frame. Move it with translate and scale",
          "stranger",
        ],
        "revived": "translate: 12.5cqw 0px",
      }
    `),
  TIMEOUT,
);
