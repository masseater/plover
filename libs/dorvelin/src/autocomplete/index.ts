import { Array as Arr, Schema, pipe } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  Autocomplete as KitAutocomplete,
  AutocompleteEvents as KitAutocompleteEvents,
  AutocompleteProps as KitAutocompleteProps,
} from "effect/ui/kit";

import { choiceIn, locksOf, opens } from "#/describe-choices/index.ts";
import { describePart, does, sets, takes } from "#/describe-part/index.ts";
import { flag, shownWhen } from "#/flag.ts";
import {
  LOADING_OPTION,
  MoreEvents,
  MoreFields,
  NearEnd,
  SheetFields,
  asSheet,
  sheetChanges,
} from "#/listbox-extras/index.ts";

/**
 * @hime5 dorvelin.autocomplete.props
 * @stability experimental
 */
export const AutocompleteProps = Schema.Struct({
  ...KitAutocompleteProps.fields,
  ...MoreFields,
  ...SheetFields,
});

/**
 * @hime5 dorvelin.autocomplete.events
 * @stability experimental
 */
export const AutocompleteEvents = Schema.Union([KitAutocompleteEvents, MoreEvents]);

/** @hime5 dorvelin.autocomplete.message */
const AutocompleteMessage = UiSchema.TaggedEnum({
  Asked: { event: KitAutocompleteEvents },
  ReachedEnd: {},
  MatchedSheet: { matches: Schema.Boolean },
});

/** @hime5 dorvelin.autocomplete.headless */
const Headless = Html.component({
  name: "DorvelinAutocomplete",
  props: AutocompleteProps,
  model: Schema.Struct({ sheet: Schema.Boolean }),
  message: AutocompleteMessage,
  events: AutocompleteEvents,
  restore: false,
}).make({
  init: () => ({ sheet: false }),
  update: {
    Asked: (step, { event }) => step.emit(event),
    ReachedEnd: (step) => step.emit(MoreEvents.RequestedMore()),
    MatchedSheet: (step, { matches }) => step.evolve({ sheet: matches }),
  },
  subscriptions: ({ props }) =>
    sheetChanges(props.sheet, (matches) => AutocompleteMessage.MatchedSheet({ matches })),
  parts: (part, { sheet }) => {
    const { more, loading = false, sheet: _query, ...props } = part.props;
    const nearEnd = NearEnd({ count: Arr.length(props.items), loading });
    const end = part.part("div", (element) =>
      element.attrs({ ...LOADING_OPTION, "data-loading": flag(loading) }).onMount(
        pipe(
          nearEnd,
          Mount.map(() => AutocompleteMessage.ReachedEnd()),
        ),
      ),
    );
    return part.child(KitAutocomplete, {
      props: { ...props, modal: props.modal === true || sheet },
      onEmit: (event) => AutocompleteMessage.Asked({ event }),
      parts: (autocomplete) => ({
        ...autocomplete,
        sheet,
        popup: part.part(autocomplete.popup, (element) => asSheet(element, sheet)),
        more: shownWhen(more === true, end),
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
    more: props.more,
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
    more: does("Load more suggestions.", () => MoreEvents.RequestedMore()),
  },
});
