import { Array as Arr, Option, Schema, pipe } from "effect";
import { UiSchema, View } from "effect/ui";
import { Html } from "effect/ui/html";
import { VirtualList as KitVirtualList } from "effect/ui/kit";

import { flag, stateless } from "#/flag.ts";
import { valuesIn } from "#/listbox-extras/index.ts";
import { ownStyle } from "#/own-style.ts";
import { HeadlessTree, TreeEvents } from "#/tree/index.ts";
import type { TreeRow } from "#/tree/index.ts";

import {
  TimeWindow,
  WaterfallSpan,
  barFor,
  percentAt,
  placeOf,
  placesOf,
  rowsAt,
  spanTree,
  ticksIn,
  wholeWindow,
} from "./layout.ts";

/**
 * @hime5 dorvelin.waterfall.props
 * @stability experimental
 */
export const WaterfallProps = Schema.Struct({
  spans: Schema.Array(WaterfallSpan),
  expanded: Schema.Array(Schema.String),
  value: Schema.String.pipe(Schema.NullOr, Schema.optional),
  window: Schema.optional(TimeWindow),
  rowSize: Schema.optional(Schema.Finite),
  ticks: Schema.optional(Schema.Finite),
  label: Schema.optional(Schema.String),
});

/**
 * @hime5 dorvelin.waterfall.events
 * @stability experimental
 */
export const WaterfallEvents = UiSchema.TaggedEnum({
  Toggled: { value: Schema.String, open: Schema.Boolean },
  Picked: { value: Schema.String },
});

/** @stability experimental */
export const waterfallEvents = (): typeof WaterfallEvents => WaterfallEvents;

/** @hime5 dorvelin.waterfall.message */
const WaterfallMessage = UiSchema.TaggedEnum({
  Told: { event: WaterfallEvents },
  Passed: {},
});

/** @hime5 dorvelin.waterfall.row-size */
const ROW_SIZE = 28;

/** @hime5 dorvelin.waterfall.tick-count */
const TICKS = 6;

/** @hime5 dorvelin.waterfall.first-rows */
const FIRST_ROWS = 20;

const heardFrom = (event: typeof TreeEvents.Type): typeof WaterfallMessage.Type =>
  TreeEvents.matchOrElse(
    event,
    {
      Toggled: ({ value, open }) =>
        WaterfallMessage.Told({ event: WaterfallEvents.Toggled({ value, open }) }),
      Picked: ({ value }) =>
        pipe(
          Arr.head(value),
          Option.map((picked) =>
            WaterfallMessage.Told({ event: WaterfallEvents.Picked({ value: picked }) }),
          ),
          Option.getOrElse(() => WaterfallMessage.Passed()),
        ),
    },
    () => WaterfallMessage.Passed(),
  );

const listProps = (
  rows: readonly TreeRow[],
  active: string,
): {
  readonly count: number;
  readonly initialCount: number;
  readonly sticky: readonly number[];
} => ({
  count: Arr.length(rows),
  initialCount: FIRST_ROWS,
  sticky: placesOf(rows, active),
});

/**
 * @hime5 dorvelin.waterfall.headless
 * @internal
 */
export const HeadlessWaterfall = Html.component({
  name: "Waterfall",
  props: WaterfallProps,
  model: Schema.Null,
  message: WaterfallMessage,
  events: WaterfallEvents,
  restore: false,
}).make({
  init: stateless,
  update: {
    Told: (step, { event }) => step.emit(event),
    Passed: (step) => step.model,
  },
  parts: (part) => {
    const { spans, expanded, value, label, rowSize = ROW_SIZE, ticks = TICKS } = part.props;
    const shown = part.props.window ?? wholeWindow(spans);
    const bar = part.part("span", (element, id: string) => {
      const { left, width, cut } = barFor(spans, shown, id);
      return element
        .attrs({ "aria-hidden": "true", "data-cut": flag(cut) })
        .forward(
          ownStyle({ position: "absolute", insetInlineStart: `${left}%`, width: `${width}%` }),
        );
    });
    const tick = part.part("span", (element, at: number) =>
      element
        .attr("aria-hidden", "true")
        .forward(ownStyle({ position: "absolute", insetInlineStart: percentAt(at, shown) })),
    );
    return part.child(HeadlessTree, {
      props: { items: spanTree(spans), expanded, value: valuesIn(value), label },
      onEmit: heardFrom,
      parts: (tree) =>
        part.child(KitVirtualList, {
          props: { ...listProps(tree.rows, tree.active), itemSize: rowSize },
          onEmit: () => WaterfallMessage.Passed(),
          parts: (list) => ({
            window: shown,
            ticks: ticksIn(shown, ticks),
            rows: rowsAt(tree.rows, list.items),
            viewport: part.part(list.viewport, (element) => element.attr("tabindex", "-1")),
            root: View.wrapPart(
              tree.root,
              <Element extends View.PartTarget<"div">>(
                element: Element,
              ): ReturnType<typeof tree.root<Element>> => tree.root(list.list(element)),
            ),
            row: View.wrapPart(
              tree.row,
              <Element extends View.PartTarget<"div">>(
                element: Element,
                id: string,
              ): ReturnType<typeof tree.row<Element>> =>
                tree.row(list.item({ element, index: placeOf(tree.rows, id) }), id),
            ),
            toggle: tree.toggle,
            bar,
            tick,
          }),
        }),
    });
  },
});
