import { Function, Array as Arr, Boolean as Bool, Option, pipe } from "effect";
import { Mount } from "effect/ui";
import { Html } from "effect/ui/html";
import { Positioning } from "effect/ui/kit";

import { ShowActive, isClosed } from "#/active-list/index.ts";
import { only, spoken, sends, when } from "#/flag.ts";

import {
  TriggerMenuEvents,
  TriggerMenuProps,
  TriggerMessage,
  TriggerModel,
  activeIn,
  heard,
  itemMarks,
  keyed,
  listed,
  picking,
  placing,
  sourceOf,
  wrote,
} from "./state.ts";
import type { Props } from "./state.ts";
import { WatchTrigger } from "./watch-trigger.ts";
import type { TriggerTold } from "./watch-trigger.ts";

type Message = typeof TriggerMessage.Type;

const watching = (
  { sources }: Props,
  shown: Readonly<{ open: boolean; picks: number }>,
): Mount.Issued<Message, never, HTMLElement, TriggerTold> => {
  const marks = pipe(
    sources,
    Arr.map(({ mark }) => mark),
  );
  return pipe(
    WatchTrigger({ marks, ...shown }),
    Mount.map((told) => heard(told)),
  );
};

const tracking = (
  args: Positioning.TrackPositionArgs,
): Mount.Issued<Message, never, HTMLElement, Positioning.Placement> =>
  pipe(
    Positioning.TrackPosition(args),
    Mount.map((placement) => TriggerMessage.Placed({ placement })),
  );

/**
 * @internal
 */
export const HeadlessTriggerMenu = Html.component({
  name: "TriggerMenu",
  props: TriggerMenuProps,
  model: TriggerModel,
  message: TriggerMessage,
  events: TriggerMenuEvents,
  restore: false,
}).make({
  init: () => ({
    writing: Function.constNull(),
    closed: false,
    active: Function.constNull(),
    picks: 0,
  }),
  update: {
    Wrote: (step, { writing }) => wrote(step, writing),
    Keyed: (step, { key }) => keyed(step, key),
    Pressed: (step, { value }) => picking(step, value),
    Held: (step) => step.model,
    Placed: (step) => step.model,
  },
  parts: (part, model) => {
    const { props } = part;
    const rows = listed(props, model);
    const source = sourceOf(props, model);
    const busy = Option.exists(source, ({ busy: waits }) => waits === true);
    const open = busy || Arr.isReadonlyArrayNonEmpty(rows);
    const active = Option.getOrNull(activeIn(props, model));
    const shown = Option.getOrUndefined(
      only(open && active !== null, part.id("item", active ?? "")),
    );
    const args = placing(props, model, part.id("field"));
    return {
      open,
      busy,
      items: rows,
      source: Option.getOrNull(source),
      field: part.part(["div", "textarea", "input"], (element) =>
        element
          .attrs({
            "aria-autocomplete": "list",
            ...when(open, { "aria-controls": part.id("list") }),
            "aria-activedescendant": shown,
            "data-trigger-field": part.id("field"),
          })
          .onMount(watching(props, { open, picks: model.picks })),
      ),
      positioner: part.part("div", (element) => {
        const placed = element
          .popover("manual", open)
          .attr("style", Positioning.positionerStyle(args.positionMethod));
        return Bool.match(open, {
          onFalse: () => placed,
          onTrue: () => placed.onMount(tracking(args)),
        });
      }),
      list: part.part("div", (element) =>
        element
          .attrs({ id: part.id("list"), role: "listbox" })
          .attrs({ "aria-label": props.label, ...spoken({ "aria-busy": busy }) }),
      ),
      item: part.part("div", (element, value: string) =>
        element
          .attrs({ ...itemMarks(rows, { value, active }), id: part.id("item", value) })
          .onMount(ShowActive({ active: value === active }))
          .on("mousedown", TriggerMessage.Held(), { preventDefault: true })
          .on("click", sends(!isClosed(rows, value), TriggerMessage.Pressed({ value }))),
      ),
    };
  },
});
