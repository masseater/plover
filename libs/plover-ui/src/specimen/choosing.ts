import {
  commandPaletteEvents,
  listboxEvents,
  searchSelectEvents,
  treeEvents,
  treeFromPaths,
  valuesIn,
} from "@r_masseater/dorvelin";
import { verbatim } from "@r_masseater/plover-model/i18n";
import { Function, Array as Arr, Boolean as Bool, pipe } from "effect";

import {
  CommandPalette,
  Listbox,
  Rating,
  SearchSelect,
  SegmentedControl,
  Tree,
} from "#/draw-parts/index.ts";

import { opened, set } from "./part-state.ts";
import type { Drawing } from "./part-state.ts";
import { twist } from "./twist.ts";

/** @hime5 plover.specimen.files */
const FILES = treeFromPaths(["docs/plan.md", "docs/notes.md", "README.md"]);

const switched = (values: readonly string[], value: string, on: boolean): readonly string[] =>
  Bool.match(on, {
    onFalse: () => pipe(values, Arr.difference([value])),
    onTrue: () => pipe(values, Arr.append(value)),
  });

/** @hime5 plover.specimen.ticks */
const TICKS = { true: "☑", false: "☐", mixed: "▣", all: "☑", none: "☐", some: "▣" } as const;

const files: Drawing = (html, { checked, expanded }) =>
  Tree(html, {
    props: { items: FILES, checked, expanded, label: "Files" },
    onEmit: (event) =>
      treeEvents().matchOrElse(
        event,
        {
          Toggled: ({ value, open }) => set({ expanded: switched(expanded, value, open) }),
          Checked: (kept) => set({ checked: kept.checked }),
        },
        Function.constUndefined,
      ),
    view: ({ root, row, toggle, check, rows }) =>
      root(html.div).children(
        pipe(
          rows,
          Arr.map(({ value, label, branch, open, check: tick }) => {
            const twisty = html.span.children(twist(branch, open));
            const box = html.span.children(TICKS[tick]);
            return row(html.div, value).children(
              toggle(twisty, value),
              check(box, value),
              verbatim(label),
            );
          }),
        ),
      ),
  });

/** @hime5 plover.specimen.colors */
const COLORS = [
  { value: "red", label: "Red" },
  { value: "green", label: "Green" },
  { value: "blue", label: "Blue" },
] as const;

const colors: Drawing = (html, state) =>
  Listbox(html, {
    props: { items: COLORS, value: state.colors, multiple: true, label: "Colors" },
    onEmit: (event) =>
      listboxEvents().match(event, { Picked: ({ value }) => set({ colors: valuesIn(value) }) }),
    view: ({ root, option, items }) =>
      root(html.div).children(
        pipe(
          items,
          Arr.map(({ value, label }) => option(html.div, value).children(verbatim(label))),
        ),
      ),
  });

/** @hime5 plover.specimen.people */
const PEOPLE = [
  { value: "ada", label: "Ada" },
  { value: "bob", label: "Bob" },
] as const;

const owner: Drawing = (html, state) =>
  SearchSelect(html, {
    props: { items: PEOPLE, open: state.open === "owner", value: state.owner },
    onEmit: (event) =>
      searchSelectEvents().matchOrElse(
        event,
        {
          ...opened("owner"),
          Picked: ({ value }) => set({ owner: valuesIn(value), open: "" }),
        },
        Function.constUndefined,
      ),
    view: (parts) => {
      const options = pipe(
        parts.items,
        Arr.map(({ value, label }) =>
          parts.item({ element: html.div, value }).children(verbatim(label)),
        ),
      );
      const label = parts.label(html.div).children(verbatim("Owner"));
      const search = parts.input(html.input.attr("aria-label", verbatim("Search people")));
      const chosen = verbatim(String(state.owner));
      const popup = parts.popup(html.div).children(search, parts.list(html.div).children(options));
      return html.div.children(
        label,
        parts.trigger(html.button).children(chosen),
        parts.positioner(html.div).children(popup),
      );
    },
  });

/** @hime5 plover.specimen.views */
const VIEWS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "year", label: "Year" },
] as const;

const view: Drawing = (html, state) =>
  SegmentedControl(html, {
    props: { value: state.view, items: VIEWS },
    onEmit: { Picked: ({ value }) => set({ view: value }) },
    view: ({ root, segment, indicator }) =>
      root(html.div.attr("aria-label", verbatim("View"))).children(
        indicator(html.span),
        ...pipe(
          VIEWS,
          Arr.map(({ value, label }) =>
            segment({ element: html.button, value }).children(verbatim(label)),
          ),
        ),
      ),
  });

const stars: Drawing = (html, state) =>
  Rating(html, {
    props: { value: state.stars, step: 0.5, clearable: true, label: "Stars" },
    onEmit: { Picked: ({ value }) => set({ stars: value }) },
    view: (parts) =>
      parts.root(html.div).children(
        pipe(
          parts.stars,
          Arr.map((place) => parts.star(html.span, place)),
        ),
      ),
  });

/** @hime5 plover.specimen.commands */
const COMMANDS = [
  { value: "open", label: "Open file", group: "File", shortcut: { key: "o", mod: true } },
  { value: "theme", label: "Theme", group: "View" },
  { value: "theme-dark", label: "Dark", parent: "theme" },
  { value: "theme-light", label: "Light", parent: "theme" },
] as const;

const commands: Drawing = (html, { commandPath }) =>
  CommandPalette(html, {
    props: { items: COMMANDS, path: commandPath, label: "Commands" },
    onEmit: (event) =>
      commandPaletteEvents().matchOrElse(
        event,
        {
          Picked: ({ value }) => set({ command: value }),
          RequestedPath: ({ path }) => set({ commandPath: path }),
        },
        Function.constUndefined,
      ),
    view: (parts) => {
      const groups = pipe(
        parts.groups,
        Arr.map(({ label, items }) =>
          parts.group(html.div, label).children(
            parts.groupLabel(html.div, label).children(verbatim(label)),
            ...pipe(
              items,
              Arr.map((item) => parts.item(html.div, item.value).children(verbatim(item.label))),
            ),
          ),
        ),
      );
      return html.div.children(parts.input(html.input), parts.list(html.div).children(groups));
    },
  });

/**
 * @hime5 plover.specimen.choosing
 * @internal
 */
export const CHOOSING = { files, colors, owner, view, stars, commands } as const;
