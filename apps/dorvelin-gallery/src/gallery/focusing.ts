import {
  KeepFocus,
  MoveGridFocus,
  MoveSpatialFocus,
  RecallInput,
  TrackHold,
  TrackPreview,
  TrackRepeat,
  TrackWheelPicker,
  previewEvents,
} from "@r_masseater/dorvelin/behaviors";
import { Array as Arr, Option, pipe } from "effect";
import { Mount } from "effect/ui";
import type { Html } from "effect/ui/html";

import type { Built } from "#/gallery/built.ts";
import { ONE } from "#/numbers.ts";
import { scene } from "#/scene.ts";

/** @hime5 dorvelin-gallery.six */
const SIX = ["a", "b", "c", "d", "e", "f"] as const;

/** @hime5 dorvelin-gallery.columns */
const THREE_WIDE = {
  display: "grid",
  gridTemplateColumns: "repeat(3, 60px)",
} as const;

const sixItems = <Msg>(html: Html.H<Msg>): Built<Msg, "div"> => {
  const items = pipe(
    SIX,
    Arr.map((id) => html.button.attr("data-focus-item", "").children(id)),
  );
  return html.div.style(THREE_WIDE).children(...items);
};

/** @hime5 dorvelin-gallery.grid-focus */
const gridFocus = scene({
  init: {},
  view: (html) => sixItems(html).onMount(MoveGridFocus({ columns: 3 })),
});

/** @hime5 dorvelin-gallery.spatial-focus */
const spatialFocus = scene({
  init: {},
  view: (html) => sixItems(html).onMount(MoveSpatialFocus()),
});

/** @hime5 dorvelin-gallery.keep-focus */
const keepFocus = scene({
  init: { items: ["a", "b", "c"] },
  view: (html, { items }, set) => {
    const buttons = pipe(
      items,
      Arr.map((id) => {
        const left = pipe(
          items,
          Arr.filter((item) => item !== id),
        );
        return html.button
          .key(id)
          .attr("data-focus-item", "")
          .on("click", set({ items: left }))
          .children(`Remove ${id}`);
      }),
    );
    const tracked = pipe(
      KeepFocus(),
      Mount.map(() => set({})),
    );
    return html.div.onMount(tracked).children(...buttons);
  },
});

/** @hime5 dorvelin-gallery.hold */
const hold = scene({
  init: { told: "" },
  view: (html, { told }, set) => {
    const tracked = pipe(
      TrackHold({ millis: 200 }),
      Mount.map((next) => set({ told: `${told} ${next}` })),
    );
    const button = html.button.onMount(tracked).children("Hold");
    return html.div
      .on("click", set({ told: `${told} click` }))
      .children(button, html.output.children(told));
  },
});

/** @hime5 dorvelin-gallery.repeat */
const repeat = scene({
  init: { count: 0 },
  view: (html, { count }, set) => {
    const tracked = pipe(
      TrackRepeat({ delay: 100, interval: 50 }),
      Mount.map(() => set({ count: count + ONE })),
    );
    const button = html.button.onMount(tracked).children("More");
    return html.div.children(button, html.output.children(String(count)));
  },
});

/** @hime5 dorvelin-gallery.preview */
const preview = scene({
  init: { shown: "", value: "red" },
  view: (html, { shown, value }, set) => {
    const items = pipe(
      ["red", "blue"],
      Arr.map((colour) => html.button.attr("data-preview", colour).children(colour)),
    );
    const tracked = pipe(
      TrackPreview(),
      Mount.map((told) =>
        previewEvents().match(told, {
          Shown: (given) => set({ shown: given.value }),
          Cleared: () => set({ shown: "" }),
          Picked: (given) => set({ value: given.value }),
        }),
      ),
    );
    return html.div
      .attr("data-value", `${value} ${shown}`)
      .onMount(tracked)
      .children(...items);
  },
});

/** @hime5 dorvelin-gallery.recall */
const recall = scene({
  init: { value: "", sent: "" },
  view: (html, { value, sent }, set) => {
    const tracked = pipe(
      RecallInput({ entries: ["first", "second"] }),
      Mount.map((entry) => set({ value: entry })),
    );
    const field = html.input
      .attrs({ "aria-label": "Prompt" })
      .prop("value", value)
      .on("input", ({ value: typed }) => set({ value: typed }))
      .on("keydown", ({ key }) =>
        pipe(
          Option.liftPredicate(set({ value: "", sent: value }), () => key === "Enter"),
          Option.getOrUndefined,
        ),
      )
      .onMount(tracked);
    return html.div.children(field, html.output.children(`${value} (${sent})`));
  },
});

/** @hime5 dorvelin-gallery.wheel-picker */
const wheelPicker = scene({
  init: { index: 1 },
  view: (html, { index }, set) => {
    const items = pipe(
      SIX,
      Arr.map((id) => html.div.style({ height: "30px" }).children(id)),
    );
    const tracked = pipe(
      TrackWheelPicker({ index, count: 6 }),
      Mount.map((next) => set({ index: next })),
    );
    return html.div
      .attrs({
        role: "spinbutton",
        tabindex: "0",
        "aria-label": "Letter",
        "aria-valuenow": String(index),
      })
      .style({ height: "30px", width: "60px" })
      .onMount(tracked)
      .children(...items);
  },
});

/** @hime5 dorvelin-gallery.focusing */
export const FOCUSING = {
  gridFocus,
  spatialFocus,
  keepFocus,
  hold,
  repeat,
  preview,
  recall,
  wheelPicker,
} as const;
