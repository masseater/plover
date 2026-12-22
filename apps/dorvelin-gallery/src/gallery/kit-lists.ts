import {
  NavigationLinks,
  SortableGroup,
  SortableList,
  ToastProvider,
  Toolbar,
  VirtualGrid,
  VirtualList,
} from "@r_masseater/dorvelin";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import type { Built } from "#/gallery/built.ts";
import { scene } from "#/scene.ts";

/** @hime5 dorvelin-gallery.row-count */
const ROWS = 1000;

interface Sorted<Element> {
  readonly element: Element;
  readonly id: string;
}

interface SortableParts<Msg> {
  readonly item: (row: Sorted<Built<Msg, "li">>) => Built<Msg, "li">;
  readonly handle: (grip: Sorted<Built<Msg, "button">>) => Built<Msg, "button">;
}

const sortableRows = <Msg>(
  html: Html.H<Msg>,
  { item, handle }: SortableParts<Msg>,
  ids: readonly string[],
): readonly Built<Msg, "li">[] =>
  pipe(
    ids,
    Arr.map((id) => {
      const grip = handle({ element: html.button.attr("aria-label", `Move ${id}`), id });
      return item({ element: html.li.children(grip, id), id });
    }),
  );

/** @hime5 dorvelin-gallery.sortable-list */
const sortableList = scene({
  init: { items: ["one", "two", "three"] },
  view: (html, { items }, set) =>
    SortableList(html, {
      props: { items },
      onEmit: ({ from, to }) => {
        const held = Arr.get(items, from);
        const rest = pipe(items, Arr.remove(from));
        const after = pipe(rest, Arr.drop(to));
        return set({ items: [...Arr.take(rest, to), ...Arr.fromOption(held), ...after] });
      },
      view: ({ list, item, handle, status }) => {
        const rows = sortableRows(html, { item, handle }, items);
        return html.div.children(list(html.ul.children(...rows)), status(html.div));
      },
    }),
});

/** @hime5 dorvelin-gallery.sortable-group */
const sortableGroup = scene({
  init: { moved: "" },
  view: (html, { moved }, set) =>
    SortableGroup(html, {
      props: {
        lists: [
          { id: "todo", items: ["a", "b"] },
          { id: "done", items: ["c"] },
        ],
      },
      onEmit: ({ id, to }) => set({ moved: `${id} ${to.list} ${to.index}` }),
      view: ({ root, list, item, handle }) => {
        const drawn = sortableRows(html, { item, handle }, ["a", "b"]);
        const todo = html.ul.attr("aria-label", "To do").children(...drawn);
        const board = html.div.children(list({ element: todo, id: "todo" }));
        return html.div.children(root(board), html.output.children(moved));
      },
    }),
});

/** @hime5 dorvelin-gallery.virtual-list */
const virtualList = scene({
  init: {},
  view: (html) =>
    VirtualList(html, {
      props: { count: ROWS, itemSize: 20, initialCount: 10 },
      view: ({ viewport, list, items, item }) => {
        const rows = pipe(
          items,
          Arr.map((index) =>
            item({ element: html.li.key(String(index)).children(`Row ${index}`), index }),
          ),
        );
        const frame = html.div.style({ height: "100px", overflow: "auto" });
        const all = list(html.ul.children(...rows));
        return viewport(frame.children(all));
      },
    }),
});

/** @hime5 dorvelin-gallery.virtual-grid */
const virtualGrid = scene({
  init: {},
  view: (html) =>
    VirtualGrid(html, {
      props: {
        rows: { count: ROWS, size: 20, initialCount: 5 },
        columns: { count: ROWS, size: 60, initialCount: 5 },
      },
      view: (parts) => {
        const rows = pipe(
          parts.rows,
          Arr.map((row) => {
            const cells = pipe(
              parts.columns,
              Arr.map((column) => {
                const cell = html.div.key(String(column)).children(`${row}:${column}`);
                return parts.cell({ element: cell, index: column });
              }),
            );
            const line = html.div.key(String(row)).children(...cells);
            return parts.row({ element: line, index: row });
          }),
        );
        const frame = html.div.style({ height: "100px", width: "300px", overflow: "auto" });
        const body = parts.body(html.div.children(...rows));
        const grid = parts.grid(html.div.attr("aria-label", "Sheet").children(body));
        return parts.viewport(frame.children(grid));
      },
    }),
});

/** @hime5 dorvelin-gallery.toolbar */
const toolbar = scene({
  init: { done: "" },
  view: (html, { done }, set) =>
    Toolbar(html, {
      props: { items: [{ value: "cut" }, { value: "paste" }] },
      view: ({ root, button }) => {
        const buttons = pipe(
          ["cut", "paste"],
          Arr.map((value) => {
            const pressed = html.button.on("click", set({ done: value })).children(value);
            return button({ element: pressed, value });
          }),
        );
        const bar = root(html.div.attr("aria-label", "Edit").children(...buttons));
        return html.div.children(bar, html.output.children(done));
      },
    }),
});

/** @hime5 dorvelin-gallery.navigation-links */
const navigationLinks = scene({
  init: {},
  view: (html) =>
    NavigationLinks(html, {
      view: ({ root, list, item, link }) => {
        const links = pipe(
          ["home", "docs"],
          Arr.map((page) => {
            const element = html.a.attr("href", `#${page}`).children(page);
            return item(html.li.children(link({ element, active: page === "home" })));
          }),
        );
        return root(html.nav.attr("aria-label", "Main")).children(list(html.ul).children(...links));
      },
    }),
});

/** @hime5 dorvelin-gallery.toast-provider */
const toastProvider = scene({
  init: {},
  view: (html) =>
    ToastProvider(html, {
      view: ({ viewport }) => viewport(html.div),
    }),
});

/** @hime5 dorvelin-gallery.kit-lists */
export const KIT_LISTS = {
  sortableList,
  sortableGroup,
  virtualList,
  virtualGrid,
  toolbar,
  navigationLinks,
  toastProvider,
} as const;
