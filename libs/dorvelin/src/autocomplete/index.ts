import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  Autocomplete as KitAutocomplete,
  AutocompleteEvents as KitAutocompleteEvents,
  AutocompleteProps as KitAutocompleteProps,
} from "effect/ui/kit";

import { choiceIn, locksOf, opens } from "#/describe-choices/index.ts";
import { describePart, sets, takes } from "#/describe-part/index.ts";
import { stateless } from "#/flag.ts";
import { SheetBelow, SheetFields } from "#/listbox-extras/index.ts";

/**
 * @hime5 dorvelin.autocomplete.props
 * @stability experimental
 */
export const AutocompleteProps = Schema.Struct({ ...KitAutocompleteProps.fields, ...SheetFields });

/** @hime5 dorvelin.autocomplete.message */
const AutocompleteMessage = UiSchema.TaggedEnum({ Asked: { event: KitAutocompleteEvents } });

/** @hime5 dorvelin.autocomplete.headless */
const Headless = Html.component({
  name: "DorvelinAutocomplete",
  props: AutocompleteProps,
  model: Schema.Null,
  message: AutocompleteMessage,
  events: KitAutocompleteEvents,
  restore: false,
}).make({
  init: stateless,
  update: { Asked: (step, { event }) => step.emit(event) },
  parts: (part) => {
    const { sheet, ...props } = part.props;
    return part.child(KitAutocomplete, {
      props,
      onEmit: (event) => AutocompleteMessage.Asked({ event }),
      parts: (field) => ({
        ...field,
        popup: part.part(field.popup, (element) => element.onMount(SheetBelow({ sheet }))),
      }),
    });
  },
});

/** @stability experimental */
export const Autocomplete = describePart(Headless, {
  kind: "autocomplete",
  anchors: ["input", "trigger", "popup"],
  items: ["item"],
  face: (props) => ({
    ...locksOf(props),
    value: props.value,
    options: props.items,
    open: props.open,
  }),
  actions: {
    set: sets("Type a text.", Schema.String, (_props, value) =>
      KitAutocompleteEvents.Updated({ value, reason: "input-change" }),
    ),
    pick: takes("Fill in one suggestion.", Schema.String, (props, value) =>
      choiceIn(props.items, value, (picked) =>
        KitAutocompleteEvents.Updated({ value: picked, reason: "item-press" }),
      ),
    ),
    open: opens(
      () => KitAutocompleteEvents.RequestedOpen({ reason: "trigger-press" }),
      () => KitAutocompleteEvents.RequestedClose({ reason: "escape-key" }),
    ),
  },
});
