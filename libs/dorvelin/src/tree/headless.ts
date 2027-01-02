import { Function, Option, pipe } from "effect";
import { Mount } from "effect/ui";
import { Html } from "effect/ui/html";
import { DirectionProvider, Typeahead } from "effect/ui/kit";

import { RESTING, ShowActive, isRightToLeft } from "#/active-list/index.ts";
import { TrackTreeDrag } from "#/behaviors/index.ts";
import { flags, only, spoken, sends, when } from "#/flag.ts";
import { ownStyle } from "#/own-style.ts";

import {
  droppedOn,
  isOpen,
  dropShown,
  levelStyle,
  movedEvents,
  readTreeKey,
  rowState,
} from "./marks.ts";
import {
  TreeEvents,
  TreeMessage,
  TreeModel,
  TreeProps,
  activeRow,
  checking,
  keyed,
  picking,
  shownRows,
  switching,
} from "./state.ts";
import type { Props } from "./state.ts";

const activeValue = (props: Props, active: string | null): string =>
  pipe(
    activeRow(props, active),
    Option.map(({ value }) => value),
    Option.getOrElse(() => ""),
  );

const pressing =
  (open: boolean, value: string) =>
  ({ shift, ctrl, meta }: Html.ClickPayload): typeof TreeMessage.Type | undefined =>
    pipe(
      only(open, TreeMessage.Pressed({ value, extend: shift, add: ctrl || meta })),
      Option.getOrUndefined,
    );

/**
 * @internal
 */
export const HeadlessTree = Html.component({
  name: "Tree",
  props: TreeProps,
  model: TreeModel,
  message: TreeMessage,
  events: TreeEvents,
  reads: { direction: { provider: DirectionProvider, optional: true } },
  restore: false,
}).make({
  init: () => ({ ...RESTING, drop: Function.constNull() }),
  update: {
    Keyed: (step, { press, rtl }) => keyed(step, press, rtl),
    Pressed: (step, press) => picking(step, press),
    PressedToggle: (step, { value }) => switching(step, value),
    PressedCheck: (step, { value }) => checking(step, value),
    Dragged: (step, { move }) =>
      step
        .evolve({ drop: Option.getOrNull(dropShown(move)), active: move.id })
        .emit(...movedEvents(move)),
    Rested: (step) => step.evolve({ typing: Typeahead.reset(step.model.typing) }),
  },
  parts: (part, model) => {
    const { props } = part;
    const { multiple = false, disabled = false, label } = props;
    const rows = shownRows(props);
    const active = activeValue(props, model.active);
    const keys = readTreeKey(props, model.typing, isRightToLeft(part.reads.direction));
    const dragging = pipe(
      TrackTreeDrag({ disabled: disabled || props.movable !== true }),
      Mount.map((move) => TreeMessage.Dragged({ move })),
    );
    return {
      rows,
      active,
      root: part.part("div", (element) =>
        element
          .attrs({ role: "tree", tabindex: "0", "aria-label": label })
          .attrs(spoken({ "aria-multiselectable": multiple, "aria-disabled": disabled }))
          .attrs(when(active !== "", { "aria-activedescendant": part.id("row", active) }))
          .on("keydown", keys, { preventDefault: true })
          .onMount(dragging),
      ),
      row: part.part("div", (element, value: string) =>
        element
          .attrs({ ...rowState(props, rows, value), id: part.id("row", value), role: "treeitem" })
          .attrs({
            "data-tree-row": value,
            ...flags({ "data-active": value === active }),
            "data-drop": Option.getOrUndefined(droppedOn(model, value)),
          })
          .forward(ownStyle(levelStyle(rows, value)))
          .onMount(ShowActive({ active: value === active }))
          .on("click", pressing(isOpen(props, rows, value), value)),
      ),
      toggle: part.part("span", (element, value: string) =>
        element
          .attr("aria-hidden", "true")
          .on("click", sends(!disabled, TreeMessage.PressedToggle({ value }))),
      ),
      check: part.part("span", (element, value: string) =>
        element
          .attr("aria-hidden", "true")
          .on("click", sends(isOpen(props, rows, value), TreeMessage.PressedCheck({ value }))),
      ),
    };
  },
});
