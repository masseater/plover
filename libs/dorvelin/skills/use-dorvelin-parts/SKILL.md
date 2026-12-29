---
name: use-dorvelin-parts
description: >
  Use when an Effect UI app without Plover needs a control from @r_masseater/dorvelin, such as a
  Select with select all, a Tree, Listbox, CommandPalette, TokenInput, DateRangePicker, Resizable
  or Carousel, or a drag, resize, lasso or pan behavior for a control of its own. Covers keeping
  the state in the parent, answering every request event, styling the bare elements, and adding
  more options with LoadMore.
---

# use-dorvelin-parts

This skill exists to let an AI put a working, accessible control into an Effect UI app with `@r_masseater/dorvelin`, with the state in the app and the look left to the app. An app built with Plover imports the same parts, already styled, from `@r_masseater/plover/ui` instead.

## Setup

```sh
vp add @r_masseater/dorvelin
```

`effect` is the only peer.

## Core patterns

### Keep the state in the parent

A part draws the props it is given and asks for changes with events. Store what you accept and pass it back. The events of a part that `effect/ui/kit` also has, such as `SelectEvents`, come from `effect/ui/kit`; those of the added parts come from functions such as `treeEvents()`.

```ts
import { Tree, treeEvents, treeFromPaths } from "@r_masseater/dorvelin";
import { Array as Arr, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

const ITEMS = treeFromPaths(["src/index.ts", "src/tree.ts", "README.md"]);

const Message = UiSchema.TaggedEnum({ Told: { event: treeEvents() } });

export const Files = Html.component({
  name: "Files",
  model: Schema.Struct({
    expanded: Schema.Array(Schema.String),
    selected: Schema.Array(Schema.String),
  }),
  message: Message,
}).make({
  init: () => ({ expanded: ["src"], selected: [] }),
  update: {
    Told: ({ model }, { event }) =>
      treeEvents().matchOrElse(
        event,
        {
          Toggled: ({ value, open }) => {
            const others = pipe(model.expanded, Arr.difference([value]));
            return { ...model, expanded: open ? [...others, value] : others };
          },
          Picked: ({ value }) => ({ ...model, selected: value }),
        },
        () => model,
      ),
  },
  view: (html, { expanded, selected }) =>
    Tree(html, {
      props: { items: ITEMS, expanded, value: selected, label: "Files" },
      onEmit: (event) => Message.Told({ event }),
      view: ({ root, row, rows }) => {
        const drawn = pipe(
          rows,
          Arr.map(({ value, label }) => row(html.div.children(label), value)),
        );
        return root(html.div.children(...drawn));
      },
    }),
});
```

### Load more options

Put `LoadMore` after the options of any list. It emits when its end scrolls into view, so append the next page to the items in your state. For a list drawn without a part, put `TrackEnd` from `@r_masseater/dorvelin/behaviors` on its last element: give it the number of items shown as `count`, so that it asks again when the next page still leaves the end in view.

### Build a control of your own

`@r_masseater/dorvelin/behaviors` holds the behaviors alone, such as `TrackMove`, `TrackViewport` and `TrackLasso`. Turn one into a message with `Mount.map` and give it to `onMount`. `movedBox`, `resizedBox` and the other functions there turn what it tells into the next state.

## Common mistakes

### HIGH: Ignoring a request event

A `Select` whose parent does not store `open` after `RequestedOpen` never opens, and a `Picked` that is not stored leaves the old value on the screen. The part is not broken: the parent refused. Handle each event, or refuse on purpose.

### HIGH: Leaving out the accessible name

The parts write roles, states and keyboard handling, but the name comes from you: `label` in the props, the `label` part, or `aria-label` on the element. Without it a screen reader and an agent both see an unnamed control.

### HIGH: Drawing the label part after the parts it names

`Select`, `Combobox`, `SearchSelect` and `Autocomplete` name their trigger, popup and list from the `label` part only when `label` was called first. When you build the elements in variables, call `label` before `input`, `list` and `popup`, whatever their order on the page.

### MEDIUM: Setting a style on a part and expecting only yours

A part may add styles it needs to work, such as the size of a `Resizable` panel. Give your styles to the element before you pass it to the part, and use a class for the look.
