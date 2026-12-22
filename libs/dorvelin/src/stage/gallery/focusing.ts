import { Array as Arr, pipe } from "effect";
import { Mount } from "effect/ui";

import {
  KeepFocus,
  MoveGridFocus,
  MoveSpatialFocus,
  PreviewTold,
  RecallInput,
  TrackHold,
  TrackPreview,
  TrackRepeat,
  TrackWheelPicker,
} from "#/behaviors/index.ts";
import { ONE } from "#/numbers.ts";
import { scene } from "#/stage/scene.ts";

/** @hime5 dorvelin.stage.six */
const SIX = ["a", "b", "c", "d", "e", "f"] as const;

/** @hime5 dorvelin.stage.columns */
const THREE_WIDE = {
  display: "grid",
  gridTemplateColumns: "repeat(3, 60px)",
} as const;

/** @hime5 dorvelin.stage.grid-focus */
const gridFocus = scene({
  init: {},
  view: (html) => {
    const items = pipe(
      SIX,
      Arr.map((id) => html.button.attr("data-focus-item", "").children(id)),
    );
    return html.div
      .style(THREE_WIDE)
      .onMount(MoveGridFocus({ columns: 3 }))
      .children(...items);
  },
});

/** @hime5 dorvelin.stage.spatial-focus */
const spatialFocus = scene({
  init: {},
  view: (html) => {
    const items = pipe(
      SIX,
      Arr.map((id) => html.button.attr("data-focus-item", "").children(id)),
    );
    return html.div
      .style(THREE_WIDE)
      .onMount(MoveSpatialFocus())
      .children(...items);
  },
});

/** @hime5 dorvelin.stage.keep-focus */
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

/** @hime5 dorvelin.stage.hold */
const hold = scene({
  init: { told: "" },
  view: (html, { told }, set) => {
    const tracked = pipe(
      TrackHold({ millis: 200 }),
      Mount.map((next) => set({ told: `${told} ${next}` })),
    );
    const button = html.button.onMount(tracked).children("Hold");
    return html.div.children(button, html.output.children(told));
  },
});

/** @hime5 dorvelin.stage.repeat */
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

/** @hime5 dorvelin.stage.preview */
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
        PreviewTold.match(told, {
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

/** @hime5 dorvelin.stage.recall */
const recall = scene({
  init: { value: "" },
  view: (html, { value }, set) => {
    const tracked = pipe(
      RecallInput({ entries: ["first", "second"] }),
      Mount.map((entry) => set({ value: entry })),
    );
    return html.input
      .attrs({ "aria-label": "Prompt" })
      .prop("value", value)
      .on("input", ({ value: typed }) => set({ value: typed }))
      .onMount(tracked);
  },
});

/** @hime5 dorvelin.stage.wheel-picker */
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

/** @hime5 dorvelin.stage.focusing */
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
