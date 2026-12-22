import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";
import { AutocompleteEvents, SelectEvents } from "effect/ui/kit";

import { Autocomplete } from "#/autocomplete/index.ts";
import { Combobox } from "#/combobox/index.ts";
import { LoadMore, valuesIn } from "#/listbox-extras/index.ts";
import { Select } from "#/select/index.ts";
import type { Built } from "#/test/gallery/built.ts";
import { opening, scene, unheard } from "#/test/scene.ts";

/** @hime5 dorvelin.stage.fruits */
const FRUITS = [
  { value: "apple", label: "Apple" },
  { value: "pear", label: "Pear" },
  { value: "plum", label: "Plum", disabled: true },
  { value: "fig", label: "Fig" },
] as const;

/** @hime5 dorvelin.stage.most */
const MOST = 3;

/** @hime5 dorvelin.stage.sheet-query */
const SMALL = "(max-width: 480px)";

/** @hime5 dorvelin.stage.late-fruits */
const LATE_FRUITS = [{ value: "kiwi", label: "Kiwi" }] as const;

const grown = (all: boolean): readonly (typeof FRUITS | typeof LATE_FRUITS)[number][] => {
  if (all) {
    return [...FRUITS, ...LATE_FRUITS];
  }
  return FRUITS;
};

interface ItemParts<Msg> {
  readonly items: readonly Readonly<{ value: string; label: string }>[];
  readonly item: (drawn: ItemElement<Built<Msg, "div">>) => Built<Msg, "div">;
}

interface ItemElement<Element> {
  readonly element: Element;
  readonly value: string;
}

const drawn = <Msg>(html: Html.H<Msg>, parts: ItemParts<Msg>): readonly Built<Msg, "div">[] =>
  pipe(
    parts.items,
    Arr.map(({ label, value }) => parts.item({ element: html.div.children(label), value })),
  );

/** @hime5 dorvelin.stage.select */
const select = scene({
  init: { open: false, value: valuesIn("apple"), all: false },
  view: (html, { open, value, all }, set) =>
    Select(html, {
      props: { items: grown(all), value, open, multiple: true, selectAll: "All", sheet: SMALL },
      onEmit: (event) =>
        SelectEvents.matchOrElse(
          event,
          {
            ...opening(set),
            Picked: (picked) => set({ value: valuesIn(picked.value) }),
          },
          unheard,
        ),
      view: (parts) => {
        const options = drawn(html, parts);
        const more = LoadMore(html, {
          props: { count: Arr.length(options) },
          onEmit: () => set({ all: true }),
          view: ({ end }) => end(html.div.children("Loading more")),
        });
        const list = parts.list(html.div.children(...options));
        const popup = parts.popup(html.div.children(list, more));
        const label = parts.label(html.div.children("Fruit"));
        const trigger = parts.trigger(html.button.children(String(value)));
        return html.div.children(label, trigger, parts.positioner(html.div.children(popup)));
      },
    }),
});

/** @hime5 dorvelin.stage.combobox */
const combobox = scene({
  init: { open: false, value: valuesIn("apple"), text: "", made: Arr.empty<string>() },
  view: (html, { open, value, text, made }, set) => {
    const items = [
      ...FRUITS,
      ...pipe(
        made,
        Arr.map((name) => ({ value: name, label: name })),
      ),
    ];
    return Combobox(html, {
      props: {
        items,
        value,
        open,
        inputValue: text,
        multiple: true,
        create: "Add",
        max: MOST,
        busy: text === "busy",
      },
      onEmit: {
        ...opening(set),
        RequestedInputValue: ({ inputValue }) => set({ text: inputValue }),
        Picked: (picked) => set({ value: valuesIn(picked.value) }),
        Created: (added) => set({ made: [...made, added.text], value: [...value, added.text] }),
        Highlighted: unheard,
        Settled: unheard,
      },
      view: (parts) => {
        const options = drawn(html, parts);
        const list = parts.list(html.div.children(...options));
        const busy = parts.busy(html.div.children("Searching"));
        const popup = parts.popup(html.div.children(list, busy));
        const label = parts.label(html.div.children("Fruits"));
        return html.div.children(
          label,
          parts.input(html.input),
          html.output.children(String(value)),
          parts.positioner(html.div.children(popup)),
        );
      },
    });
  },
});

/** @hime5 dorvelin.stage.autocomplete */
const autocomplete = scene({
  init: { open: false, value: "" },
  view: (html, { open, value }, set) =>
    Autocomplete(html, {
      props: { items: FRUITS, value, open, sheet: SMALL },
      onEmit: (event) =>
        AutocompleteEvents.matchOrElse(
          event,
          { ...opening(set), Updated: (typed) => set({ value: typed.value }) },
          unheard,
        ),
      view: (parts) => {
        const options = drawn(html, parts);
        const list = parts.list(html.div.children(...options));
        const popup = parts.popup(html.div.children(list));
        const label = parts.label(html.div.children("Search"));
        return html.div.children(
          label,
          parts.input(html.input),
          parts.positioner(html.div.children(popup)),
        );
      },
    }),
});

/** @hime5 dorvelin.stage.pickers */
export const pickers = { select, combobox, autocomplete };
