import { Result, Schema, Struct, pipe } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Combobox, ComboboxProps, creates } from "#/combobox/index.ts";
import { OneOrMany, faceOfPicker, opens } from "#/describe-choices/index.ts";
import { describePart, sets } from "#/describe-part/index.ts";
import { chosenIn } from "#/pick-many/index.ts";

/**
 * @hime5 dorvelin.search-select.props
 * @stability experimental
 */
export const SearchSelectProps = Schema.Struct(
  pipe(ComboboxProps.fields, Struct.omit(["inputValue", "inputInPopup", "filteredItems"])),
);

/**
 * @hime5 dorvelin.search-select.events
 * @stability experimental
 */
export const SearchSelectEvents = UiSchema.TaggedEnum({
  Picked: { value: Schema.NullOr(OneOrMany) },
  RequestedOpen: {},
  RequestedClose: {},
  Created: { text: Schema.String },
});

/** @stability experimental */
export const searchSelectEvents = (): typeof SearchSelectEvents => SearchSelectEvents;

type Event = typeof SearchSelectEvents.Type;

/** @hime5 dorvelin.search-select.message */
const SearchSelectMessage = UiSchema.TaggedEnum({
  Asked: { event: SearchSelectEvents },
  Typed: { query: Schema.String },
  Passed: {},
});

const asked = (event: Event): typeof SearchSelectMessage.Type =>
  SearchSelectMessage.Asked({ event });

/** @hime5 dorvelin.search-select.headless */
const Headless = Html.component({
  name: "DorvelinSearchSelect",
  props: SearchSelectProps,
  model: Schema.Struct({ query: Schema.String }),
  message: SearchSelectMessage,
  events: SearchSelectEvents,
  restore: false,
}).make({
  init: () => ({ query: "" }),
  update: {
    Asked: (step, { event }) => {
      if (SearchSelectEvents.guards.Picked(event)) {
        return step.emit(event);
      }
      return step.evolve({ query: "" }).emit(event);
    },
    Typed: (step, { query }) => step.evolve({ query }),
    Passed: (step) => step.model,
  },
  parts: (part, { query }) =>
    part.child(Combobox, {
      props: { autoHighlight: true, ...part.props, inputInPopup: true, inputValue: query },
      onEmit: {
        Picked: ({ value }) => asked(SearchSelectEvents.Picked({ value })),
        Created: ({ text }) => asked(SearchSelectEvents.Created({ text })),
        RequestedOpen: () => asked(SearchSelectEvents.RequestedOpen()),
        RequestedClose: () => asked(SearchSelectEvents.RequestedClose()),
        RequestedInputValue: ({ inputValue }) => SearchSelectMessage.Typed({ query: inputValue }),
        Highlighted: () => SearchSelectMessage.Passed(),
        Settled: () => SearchSelectMessage.Passed(),
      },
      parts: (combobox) => ({ ...combobox, query }),
    }),
});

const pressed = (value: string | readonly string[] | null): Event =>
  SearchSelectEvents.Picked({ value });

/** @stability experimental */
export const SearchSelect = describePart(Headless, {
  kind: "search-select",
  anchors: ["trigger", "popup"],
  items: ["item"],
  face: faceOfPicker,
  actions: {
    set: sets("Pick an option, or several where it takes them.", OneOrMany, (props, value) =>
      pipe(chosenIn(props, value), Result.map(pressed)),
    ),
    create: creates((text) => SearchSelectEvents.Created({ text })),
    open: opens(
      () => SearchSelectEvents.RequestedOpen(),
      () => SearchSelectEvents.RequestedClose(),
    ),
  },
});
