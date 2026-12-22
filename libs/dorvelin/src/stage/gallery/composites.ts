import { Array as Arr, Option, pipe } from "effect";

import { Carousel, CarouselEvents } from "#/carousel/index.ts";
import { ColorPicker } from "#/color-picker/index.ts";
import { CommandPalette, CommandPaletteEvents } from "#/command-palette/index.ts";
import { ImageCropper, UNCROPPED } from "#/image-cropper/index.ts";
import { ZERO } from "#/numbers.ts";
import { Resizable } from "#/resizable/index.ts";
import { scene } from "#/stage/scene.ts";
import { Waterfall, WaterfallEvents } from "#/waterfall/index.ts";

/** @hime5 dorvelin.stage.commands */
const COMMANDS = [
  { value: "open", label: "Open file", group: "File", shortcut: { key: "o", mod: true } },
  { value: "save", label: "Save", group: "File", disabled: true },
  { value: "theme", label: "Theme", group: "View" },
  { value: "dark", label: "Dark", parent: "theme" },
  { value: "light", label: "Light", parent: "theme" },
] as const;

/** @hime5 dorvelin.stage.command-palette */
const commandPalette = scene({
  init: { path: Arr.empty<string>(), done: "" },
  view: (html, { path, done }, set) =>
    CommandPalette(html, {
      props: { items: COMMANDS, path, label: "Commands" },
      onEmit: (event) =>
        CommandPaletteEvents.match(event, {
          Picked: ({ value }) => set({ done: value }),
          RequestedPath: (asked) => set({ path: [...asked.path] }),
          Searched: () => set({}),
        }),
      view: (parts) => {
        const drawn = pipe(
          parts.groups,
          Arr.map(({ label, items }) => {
            const rows = pipe(
              items,
              Arr.map((item) => parts.item(html.div.children(item.label), item.value)),
            );
            const title = parts.groupLabel(html.div.children(label), label);
            return parts.group(html.div.children(title, ...rows), label);
          }),
        );
        const list = parts.list(html.div.children(...drawn));
        return html.div.children(parts.input(html.input), list, html.output.children(done));
      },
    }),
});

/** @hime5 dorvelin.stage.slides */
const SLIDES = [
  { value: "one", label: "First" },
  { value: "two", label: "Second" },
  { value: "three", label: "Third" },
] as const;

/** @hime5 dorvelin.stage.carousel */
const carousel = scene({
  init: { index: 0, playing: false },
  view: (html, state, set) =>
    Carousel(html, {
      props: { slides: SLIDES, ...state, loop: true, every: 400, label: "Pictures" },
      onEmit: (event) =>
        CarouselEvents.match(event, {
          Requested: ({ index }) => set({ index }),
          RequestedPlay: ({ playing }) => set({ playing }),
        }),
      view: (parts) => {
        const slides = pipe(
          SLIDES,
          Arr.map(({ value, label }) => {
            const sized = { flex: "0 0 100%", height: "80px" };
            return parts.slide(html.div.style(sized).children(label), value);
          }),
        );
        const dots = pipe(
          SLIDES,
          Arr.map(({ value }) => parts.dot(html.button.children("o"), value)),
        );
        const row = html.div.style({ display: "flex", overflow: "hidden", width: "300px" });
        const viewport = parts.viewport(row.children(...slides));
        const previous = parts.turn(html.button.children("<"), "previous");
        const next = parts.turn(html.button.children(">"), "next");
        const play = parts.play(html.button.children("||"));
        return parts.root(html.div.children(viewport, previous, next, play, ...dots));
      },
    }),
});

/** @hime5 dorvelin.stage.color-picker */
const colorPicker = scene({
  init: { value: "#3366cc" },
  view: (html, { value }, set) =>
    ColorPicker(html, {
      props: { value, alpha: true, label: "Ink", swatches: [{ value: "#ff0000", label: "Red" }] },
      onEmit: { Changed: (changed) => set({ value: changed.value }) },
      view: (parts) => {
        const square = html.div.style({ position: "relative", width: "200px", height: "100px" });
        const swatches = pipe(
          parts.swatches,
          Arr.map((swatch) => parts.swatch(html.button.children("*"), swatch.value)),
        );
        const area = parts.area(square.children(parts.thumb(html.div)));
        const dials = [parts.hue(html.input), parts.alpha(html.input), parts.input(html.input)];
        return parts.root(html.div.children(area, ...dials, ...swatches));
      },
    }),
});

/** @hime5 dorvelin.stage.picture */
const PICTURE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='100'%3E%3Crect width='100' height='100' fill='red'/%3E%3C/svg%3E";

/** @hime5 dorvelin.stage.quarter-turn */
const QUARTER = 90;

/** @hime5 dorvelin.stage.image-cropper */
const imageCropper = scene({
  init: { value: UNCROPPED },
  view: (html, { value }, set) =>
    ImageCropper(html, {
      props: { source: PICTURE, alt: "A red half", value, label: "Portrait" },
      onEmit: { Changed: (changed) => set({ value: changed.value }) },
      view: (parts) => {
        const frame = html.div.style({ position: "relative", width: "300px", height: "150px" });
        const corner = parts.handle(html.button.children("+"), "bottom-right");
        const box = parts.box(html.div.children(corner));
        const view = parts.view(frame.children(parts.image(html.img), box));
        const turnBy = parts.turnBy(html.button.children("R"), QUARTER);
        const flip = parts.flip(html.button.children("F"), "x");
        const dials = [parts.zoom(html.input), parts.turn(html.input), turnBy, flip];
        return parts.root(html.div.children(view, ...dials));
      },
    }),
});

/** @hime5 dorvelin.stage.panels */
const PANELS = [
  { value: "list", label: "List", min: 20, collapsible: true, size: 40 },
  { value: "detail", label: "Detail", min: 30, size: 60 },
] as const;

const evenly = (): readonly number[] =>
  pipe(
    PANELS,
    Arr.map(({ size }) => size),
  );

/** @hime5 dorvelin.stage.resizable */
const resizable = scene({
  init: { sizes: evenly() },
  view: (html, { sizes }, set) =>
    Resizable(html, {
      props: { panels: PANELS, sizes, step: 5, label: "Panes" },
      onEmit: { Resized: (changed) => set({ sizes: changed.sizes }) },
      view: (parts) => {
        const [list, detail] = pipe(
          PANELS,
          Arr.map(({ value, label }) => parts.panel(html.div.children(label), value)),
        );
        const line = parts.handle(html.div.style({ width: "10px", flex: "none" }), ZERO);
        const row = html.div.style({ display: "flex", width: "410px", height: "60px" });
        const shown = pipe(
          Arr.make(Option.fromUndefinedOr(list), Option.some(line), Option.fromUndefinedOr(detail)),
          Arr.getSomes,
        );
        return html.div.children(
          parts.root(row.children(...shown)),
          html.output.children(String(sizes)),
        );
      },
    }),
});

/** @hime5 dorvelin.stage.spans */
const SPANS = [
  { id: "a", label: "request", start: 0, end: 100 },
  { id: "b", label: "query", start: 10, end: 60, parent: "a" },
  { id: "c", label: "render", start: 60, end: 95, parent: "a" },
] as const;

/** @hime5 dorvelin.stage.waterfall */
const waterfall = scene({
  init: { expanded: Arr.empty<string>(), value: "a" },
  view: (html, { expanded, value }, set) =>
    Waterfall(html, {
      props: { spans: SPANS, expanded, value, label: "Trace" },
      onEmit: (event) =>
        WaterfallEvents.match(event, {
          Toggled: (branch) =>
            set({
              expanded: pipe(
                ["a"],
                Arr.filter(() => branch.open),
              ),
            }),
          Picked: (span) => set({ value: span.value }),
        }),
      view: (parts) => {
        const rows = pipe(
          parts.rows,
          Arr.map((row) => {
            const twisty = parts.toggle(html.span.children(">"), row.value);
            const bar = parts.bar(html.span, row.value);
            return parts.row(html.div.children(twisty, row.label, bar), row.value);
          }),
        );
        const frame = html.div.style({ height: "120px", width: "400px", overflow: "auto" });
        const root = parts.root(html.div.children(...rows));
        return parts.viewport(frame.children(root));
      },
    }),
});

/** @hime5 dorvelin.stage.composites */
export const COMPOSITES = {
  commandPalette,
  carousel,
  colorPicker,
  imageCropper,
  resizable,
  waterfall,
} as const;
