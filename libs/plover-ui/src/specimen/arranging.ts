import { carouselEvents } from "@r_masseater/dorvelin";
import { verbatim } from "@r_masseater/plover-model/i18n";
import { Array as Arr, pipe } from "effect";

import { Carousel, ColorPicker, ImageCropper, Resizable } from "#/draw-parts/index.ts";
import { Stack } from "#/layout/index.ts";

import { set } from "./part-state.ts";
import type { Drawing } from "./part-state.ts";

const color: Drawing = (html, state) =>
  ColorPicker(html, {
    props: {
      value: state.color,
      alpha: true,
      label: "Ink",
      swatches: [{ value: "#ff0000", label: "Red" }],
    },
    onEmit: { Changed: ({ value }) => set({ color: value }) },
    view: (parts) =>
      parts.root(html.div).children(
        parts.area(html.div).children(parts.thumb(html.div)),
        parts.hue(html.input),
        parts.alpha(html.input),
        parts.input(html.input),
        ...pipe(
          parts.swatches,
          Arr.map(({ value }) => parts.swatch(html.button, value)),
        ),
      ),
  });

/** @hime5 plover.specimen.right-angle */
const RIGHT_ANGLE = 90;

const portrait: Drawing = (html, { crop }) =>
  ImageCropper(html, {
    props: { source: "/icon-512.png", alt: "Icon of the app", value: crop, label: "Icon" },
    onEmit: { Changed: ({ value }) => set({ crop: value }) },
    view: (parts) => {
      const picture = parts
        .image(html.img)
        .attrs({ width: "512", height: "512", fetchpriority: "high" });
      const handles = [
        parts.handle(html.button, "top-left"),
        parts.handle(html.button, "top-right"),
        parts.handle(html.button, "bottom-left"),
        parts.handle(html.button, "bottom-right"),
      ];
      const box = parts.box(html.div).children(handles);
      return parts
        .root(html.div)
        .children(
          parts.view(html.div).children(picture, box),
          parts.zoom(html.input),
          parts.turn(html.input),
          parts.turnBy(html.button, RIGHT_ANGLE).children(verbatim("↻")),
          parts.flip(html.button, "x").children(verbatim("⇋")),
        );
    },
  });

/** @hime5 plover.specimen.panels */
const PANELS = [
  { value: "list", label: "List", min: 20, collapsible: true, size: 40 },
  { value: "detail", label: "Detail", min: 30, size: 60 },
] as const;

/** @hime5 plover.specimen.start-index */
const START_INDEX = 0;

const panes: Drawing = (html, { sizes }) =>
  Resizable(html, {
    props: { panels: PANELS, sizes, step: 5, label: "Panes" },
    onEmit: { Resized: (changed) => set({ sizes: changed.sizes }) },
    view: ({ root, panel, handle }) => {
      const [list, detail] = pipe(
        ["List", "Detail"] as const,
        Arr.map((name) => Stack(html.div, { padding: "sm" }).children(verbatim(name))),
      );
      return root(html.div).children(
        panel(html.div, "list").children(list),
        handle(html.div, START_INDEX),
        panel(html.div, "detail").children(detail),
      );
    },
  });

/** @hime5 plover.specimen.slides */
const SLIDES = [
  { value: "one", label: "First" },
  { value: "two", label: "Second" },
  { value: "three", label: "Third" },
] as const;

const slides: Drawing = (html, { slide, playing }) =>
  Carousel(html, {
    props: { slides: SLIDES, index: slide, playing, loop: true, every: 400, label: "Pictures" },
    onEmit: (event) =>
      carouselEvents().match(event, {
        Requested: ({ index }) => set({ slide: index }),
        RequestedPlay: (asked) => set({ playing: asked.playing }),
      }),
    view: (parts) => {
      const drawn = pipe(
        SLIDES,
        Arr.map(({ value, label }) => parts.slide(html.div, value).children(verbatim(label))),
      );
      const dots = pipe(
        SLIDES,
        Arr.map(({ value }) => parts.dot(html.button, value).children(verbatim("•"))),
      );
      const controls = html.div.children(
        parts.turn(html.button, "previous").children(verbatim("‹")),
        parts.turn(html.button, "next").children(verbatim("›")),
        parts.play(html.button).children(verbatim("▶")),
        ...dots,
      );
      return parts.root(html.div).children(parts.viewport(html.div).children(drawn), controls);
    },
  });

/**
 * @hime5 plover.specimen.arranging
 * @internal
 */
export const ARRANGING = { color, portrait, panes, slides } as const;
