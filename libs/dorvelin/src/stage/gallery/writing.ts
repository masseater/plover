import { Array as Arr, pipe } from "effect";

import { valuesIn } from "#/listbox-extras/index.ts";
import { SearchSelect, SearchSelectEvents } from "#/search-select/index.ts";
import { opening, scene, unheard } from "#/stage/scene.ts";
import {
  TextSegment,
  TokenInput,
  TokenInputEvents,
  plainText,
  wordsPut,
  tokenPut,
} from "#/token-input/index.ts";
import { TriggerMenu, TriggerMenuEvents } from "#/trigger-menu/index.ts";

/** @hime5 dorvelin.stage.people */
const PEOPLE = [
  { value: "ada", label: "Ada" },
  { value: "bob", label: "Bob" },
] as const;

/** @hime5 dorvelin.stage.written */
const WRITTEN = [
  TextSegment.Words({ text: "Hi " }),
  TextSegment.Token({ token: { value: "ada", label: "Ada", kind: "person" } }),
  TextSegment.Words({ text: " there" }),
];

const written = (): readonly (typeof TextSegment.Type)[] => WRITTEN;

/** @hime5 dorvelin.stage.token-input */
const tokenInput = scene({
  init: { value: written(), sent: "" },
  view: (html, { value, sent }, set) =>
    TokenInput(html, {
      props: {
        value,
        label: "Message",
        name: "message",
        history: [[TextSegment.Words({ text: "Old" })]],
      },
      onEmit: (event) =>
        TokenInputEvents.match(event, {
          Changed: (changed) => set({ value: changed.value }),
          Submitted: (kept) => set({ sent: plainText(kept.value), value: [] }),
        }),
      view: ({ field, hidden }) =>
        html.div.children(field(html.div), hidden(html.input), html.output.children(sent)),
    }),
});

const nothing = (): readonly (typeof TextSegment.Type)[] => [];

/** @hime5 dorvelin.stage.trigger-menu */
const triggerMenu = scene({
  init: { value: nothing() },
  view: (html, { value }, set) =>
    TokenInput(html, {
      props: { value, label: "Reply", submitOn: "mod-enter" },
      onEmit: (event) =>
        TokenInputEvents.match(event, {
          Changed: (changed) => set({ value: changed.value }),
          Submitted: () => set({}),
        }),
      view: (input) =>
        TriggerMenu(html, {
          props: {
            sources: [
              { mark: "@", items: PEOPLE },
              { mark: "/", items: [{ value: "shrug", label: "Shrug" }] },
            ],
            label: "Suggestions",
          },
          onEmit: (event) =>
            TriggerMenuEvents.match(event, {
              Searched: () => set({}),
              Picked: ({ mark, value: picked, at }) => {
                if (mark === "/") {
                  return set({ value: wordsPut(value, at, picked) });
                }
                const token = { value: picked, label: picked, kind: "person" };
                return set({ value: tokenPut(value, at, token) });
              },
            }),
          view: (menu) => {
            const items = pipe(
              menu.items,
              Arr.map((item) => menu.item(html.div.children(item.label), item.value)),
            );
            const list = menu.list(html.div.children(...items));
            const positioner = menu.positioner(html.div.children(list));
            const field = menu.field(input.field(html.div));
            return html.div.children(field, positioner);
          },
        }),
    }),
});

/** @hime5 dorvelin.stage.search-select */
const searchSelect = scene({
  init: { open: false, value: valuesIn("ada") },
  view: (html, { open, value }, set) =>
    SearchSelect(html, {
      props: { items: PEOPLE, open, value },
      onEmit: (event) =>
        SearchSelectEvents.matchOrElse(
          event,
          {
            ...opening(set),
            Picked: (picked) => set({ value: valuesIn(picked.value), open: false }),
          },
          unheard,
        ),
      view: (parts) => {
        const options = pipe(
          parts.items,
          Arr.map((item) =>
            parts.item({ element: html.div.children(item.label), value: item.value }),
          ),
        );
        const label = parts.label(html.div.children("Owner"));
        const list = parts.list(html.div.children(...options));
        const chosen = parts.trigger(html.button.children(String(value)));
        const search = parts.input(html.input.attr("aria-label", "Search people"));
        const popup = parts.popup(html.div.children(search, list));
        return html.div.children(label, chosen, parts.positioner(html.div.children(popup)));
      },
    }),
});

/** @hime5 dorvelin.stage.writing */
export const WRITING = { tokenInput, triggerMenu, searchSelect } as const;
