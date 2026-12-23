import { Option, pipe } from "effect";
import { Mount } from "effect/ui";
import { Html } from "effect/ui/html";
import { DirectionProvider, Typeahead } from "effect/ui/kit";

import { RESTING, ShowActive, isRightToLeft, pressedInside } from "#/active-list/index.ts";
import { TrackTreeDrag } from "#/behaviors/index.ts";
import { flag, only, said, stateless } from "#/flag.ts";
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

/**
 * @hime5 dorvelin.tree.headless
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
  init: () => ({ ...RESTING, drop: stateless() }),
  update: {
    Keyed: (step, { press, rtl }) => keyed(step, press, rtl),
    Pressed: (step, press) => picking(step, press),
    PressedToggle: (step, { value }) => switching(step, value),
    PressedCheck: (step, { value }) => checking(step, value),
    Dragged: (step, { move }) =>
      step.evolve({ drop: dropShown(move), active: move.id }).emit(...movedEvents(move)),
    Rested: (step) => step.evolve({ typing: Typeahead.reset(step.model.typing) }),
  },
  parts: (part, model) => {
    const { props } = part;
    const { multiple = false, disabled = false, label } = props;
    const rows = shownRows(props);
    const active = activeValue(props, model.active);
    const keys = readTreeKey(props, model.typing, isRightToLeft(part.reads.direction));
    const dragging = pipe(
      TrackTreeDrag({ disabled: props.movable !== true }),
      Mount.map((move) => TreeMessage.Dragged({ move })),
    );
    return {
      rows,
      active,
      root: part.part("div", (element) =>
        element
          .attrs({ role: "tree", tabindex: "0", "aria-label": label })
          .attrs({ "aria-multiselectable": said(multiple), "aria-disabled": said(disabled) })
          .attr("aria-activedescendant", only(active !== "", part.id("row", active)))
          .on("keydown", keys, { preventDefault: true })
          .onMount(dragging),
      ),
      row: part.part("div", (element, value: string) =>
        element
          .attrs({ ...rowState(props, rows, value), id: part.id("row", value), role: "treeitem" })
          .attrs({
            "data-tree-row": value,
            "data-active": flag(value === active),
            "data-drop": droppedOn(model, value),
          })
          .forward(ownStyle(levelStyle(rows, value)))
          .onMount(ShowActive({ active: value === active }))
          .on("click", ({ shift, ctrl, meta }) =>
            only(
              isOpen(props, rows, value),
              TreeMessage.Pressed({ value, extend: shift, add: ctrl || meta }),
            ),
          ),
      ),
      toggle: part.part("span", (element, value: string) =>
        element
          .attr("aria-hidden", "true")
          .onMount(pressedInside(value, (given) => TreeMessage.PressedToggle({ value: given }))),
      ),
      check: part.part("span", (element, value: string) =>
        element
          .attr("aria-hidden", "true")
          .onMount(pressedInside(value, (given) => TreeMessage.PressedCheck({ value: given }))),
      ),
    };
  },
});
