import { Function, Array as Arr, Option, pipe } from "effect";
import { Html } from "effect/ui/html";

import { ShowActive, isClosed, steppedTo } from "#/active-list/index.ts";
import { spoken, truth, sends, when } from "#/flag.ts";
import { AFTER_HEAD } from "#/numbers.ts";
import { shortcutOf } from "#/shortcut/index.ts";

import { entryAt, groupedCommands } from "./entries.ts";
import type { Entry } from "./entries.ts";
import {
  CommandPaletteEvents,
  CommandPaletteProps,
  PaletteMessage,
  PaletteModel,
  activeIn,
  itemMarks,
  listed,
  picking,
  pressedKey,
} from "./state.ts";
import type { Props } from "./state.ts";

const inputMarks = (label: string | undefined) =>
  ({
    role: "combobox",
    type: "text",
    autocomplete: "off",
    "aria-autocomplete": "list",
    "aria-expanded": truth(true),
    "aria-label": label,
  }) as const;

const listMarks = ({
  label,
  busy,
}: Props): Readonly<{
  role: "listbox";
  "aria-label": string | undefined;
  "aria-busy": "true" | undefined;
}> => ({ role: "listbox", "aria-label": label, ...spoken({ "aria-busy": busy }) });

const pagesOn = ({ items }: Props, path: readonly string[]): readonly Entry[] =>
  pipe(
    path,
    Arr.flatMap((value) => Option.toArray(entryAt(items, value))),
  );

/**
 * @internal
 */
export const HeadlessPalette = Html.component({
  name: "CommandPalette",
  props: CommandPaletteProps,
  model: PaletteModel,
  message: PaletteMessage,
  events: CommandPaletteEvents,
  restore: false,
}).make({
  init: () => ({ query: "", active: Function.constNull() }),
  update: {
    Typed: (step, { query }) =>
      step
        .evolve({ query, active: Function.constNull() })
        .emit(CommandPaletteEvents.Searched({ query })),
    Moved: (step, { key }) => {
      const from = Option.getOrNull(activeIn(step.props, step.model));
      const rows = listed(step.props, step.model.query);
      const next = steppedTo(rows, { from, key, orientation: "vertical" });
      return step.evolve({ active: Option.getOrElse(next, () => from) });
    },
    Hovered: (step, { value }) => step.evolve({ active: value }),
    Pressed: (step, { value }) => picking(step, value),
    Entered: (step) =>
      pipe(
        activeIn(step.props, step.model),
        Option.match({
          onNone: () => step.model,
          onSome: (value) => picking(step, value),
        }),
      ),
    Backed: (step) => {
      const path = Arr.dropRight(step.props.path ?? [], AFTER_HEAD);
      return step
        .evolve({ query: "", active: Function.constNull() })
        .emit(CommandPaletteEvents.RequestedPath({ path }));
    },
  },
  parts: (part, model) => {
    const { props } = part;
    const { path = [], label } = props;
    const rows = listed(props, model.query);
    const active = Option.getOrNull(activeIn(props, model));
    return {
      groups: groupedCommands(rows),
      query: model.query,
      path: pagesOn(props, path),
      isEmpty: Arr.isReadonlyArrayEmpty(rows),
      input: part.part("input", (element) =>
        element
          .attrs({
            ...inputMarks(label),
            "aria-controls": part.id("list"),
            ...when(active !== null, { "aria-activedescendant": part.id("item", active ?? "") }),
          })
          .value(model.query)
          .on("input", ({ value }) => PaletteMessage.Typed({ query: value }))
          .on("keydown", (event) => Option.getOrUndefined(pressedKey(props, model, event)), {
            preventDefault: true,
          }),
      ),
      list: part.part("div", (element) =>
        element.attrs({ ...listMarks(props), id: part.id("list") }),
      ),
      group: part.part("div", (element, group: string) =>
        element.attrs({ role: "group", "aria-labelledby": part.id("group", group) }),
      ),
      groupLabel: part.part("div", (element, group: string) =>
        element.attrs({ id: part.id("group", group), role: "presentation" }),
      ),
      item: part.part("div", (element, value: string) => {
        const hovers = value !== active && !isClosed(props.items, value);
        return element
          .attrs({ ...itemMarks(props, { value, active }), id: part.id("item", value) })
          .onMount(ShowActive({ active: value === active }))
          .on("pointermove", sends(hovers, PaletteMessage.Hovered({ value })))
          .on("click", sends(!isClosed(props.items, value), PaletteMessage.Pressed({ value })));
      }),
      shortcut: part.part("span", (element, value: string) =>
        element
          .attrs({ "aria-hidden": "true", "data-shortcut": "" })
          .children(shortcutOf(props.items, value).text),
      ),
      back: part.part("button", (element) =>
        element.attr("type", "button").on("click", PaletteMessage.Backed()),
      ),
    };
  },
});
