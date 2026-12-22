import { Array as Arr, pipe } from "effect";

import { Button } from "#/button/index.ts";
import { FileDrop, FileDropEvents } from "#/file-drop/index.ts";
import { Pagination } from "#/pagination/index.ts";
import { ScrollArea } from "#/scroll-area/index.ts";
import { scene } from "#/stage/scene.ts";
import { Stepper } from "#/stepper/index.ts";
import { Timeline } from "#/timeline/index.ts";

/** @hime5 dorvelin.stage.pages */
const PAGES = 12;

/** @hime5 dorvelin.stage.pagination */
const pagination = scene({
  init: { page: 6 },
  view: (html, { page }, set) =>
    Pagination(html, {
      props: { page, pages: PAGES, href: (to) => `#page-${to}` },
      onEmit: { Requested: (event) => set({ page: event.page }) },
      view: ({ root, items, link, gap, button, previousPage, nextPage }) => {
        const links = pipe(
          items,
          Arr.map((item) => {
            if (item.kind === "gap") {
              return gap(html.span.children("..."));
            }
            return link(html.a.children(String(item.page)), item.page);
          }),
        );
        const previous = button(html.button.children("Previous"), previousPage);
        const next = button(html.button.children("Next"), nextPage);
        return root(html.nav.children(previous, ...links, next));
      },
    }),
});

/** @hime5 dorvelin.stage.steps */
const STEPS = [
  { value: "cart", label: "Cart", done: true },
  { value: "address", label: "Address" },
  { value: "pay", label: "Pay" },
] as const;

/** @hime5 dorvelin.stage.stepper */
const stepper = scene({
  init: { value: "cart" },
  view: (html, { value }, set) =>
    Stepper(html, {
      props: { steps: STEPS, value, linear: true, label: "Checkout" },
      onEmit: { Requested: (event) => set({ value: event.value }) },
      view: ({ root, step, trigger, panel, move }) => {
        const steps = pipe(
          STEPS,
          Arr.map((item) => {
            const button = trigger(html.button.children(item.label), item.value);
            return step(html.li.children(button), item.value);
          }),
        );
        const panels = pipe(
          STEPS,
          Arr.map((item) => panel(html.div.children(`${item.label} form`), item.value)),
        );
        const next = move(html.button.children("Continue"), "next");
        return html.div.children(root(html.ol.children(...steps)), ...panels, next);
      },
    }),
});

/** @hime5 dorvelin.stage.happenings */
const HAPPENINGS = [
  { value: "made", label: "Order made" },
  { value: "sent", label: "Order sent" },
] as const;

/** @hime5 dorvelin.stage.timeline */
const timeline = scene({
  init: {},
  view: (html) =>
    Timeline(html, {
      props: { items: HAPPENINGS, label: "Order", feed: true },
      view: ({ root, item, label }) => {
        const drawn = pipe(
          HAPPENINGS,
          Arr.map((happening) => {
            const name = label(html.span.children(happening.label), happening.value);
            return item(html.div.children(name), happening.value);
          }),
        );
        return root(html.div.children(...drawn));
      },
    }),
});

/** @hime5 dorvelin.stage.button */
const button = scene({
  init: { pending: false },
  view: (html, { pending }, set) =>
    Button(html, {
      props: { pending, pendingText: "Saving" },
      onPress: set({ pending: true }),
    }).children("Save"),
});

/** @hime5 dorvelin.stage.many-lines */
const MANY = 30;

/** @hime5 dorvelin.stage.log */
const LINES = pipe(
  Arr.makeBy(MANY, (line) => line),
  Arr.map((line) => `Line ${line}`),
);

/** @hime5 dorvelin.stage.scroll-area */
const scrollArea = scene({
  init: { extra: Arr.empty<string>() },
  view: (html, { extra }, set) => {
    const area = ScrollArea(html, {
      props: { stickToEnd: true, scrollbars: "always" },
      view: (parts) => {
        const lines = pipe(
          [...LINES, ...extra],
          Arr.map((line) => html.div.children(line)),
        );
        const sized = html.div.style({ height: "100px", overflow: "auto" });
        const viewport = parts.viewport(sized).children(parts.content(html.div).children(...lines));
        const end = parts.toEnd(html.button.children("End"));
        const bar = parts.scrollbar({ element: html.div, thumb: html.div });
        return parts.root(html.div).children(viewport, bar, end);
      },
    });
    const more = html.button.on("click", set({ extra: [...extra, "More"] })).children("Add");
    return html.div.children(area, more);
  },
});

/** @hime5 dorvelin.stage.file-drop */
const fileDrop = scene({
  init: { files: Arr.empty<File>(), reason: "" },
  view: (html, { files, reason }, set) =>
    FileDrop(html, {
      props: { files, multiple: true, accept: ["text/plain"], name: "notes" },
      onEmit: (event) =>
        FileDropEvents.match(event, {
          Picked: (picked) => set({ files: [...files, ...picked.files] }),
          Rejected: (rejected) => set({ reason: rejected.reason }),
          Removed: ({ index }) => set({ files: pipe(files, Arr.remove(index)) }),
        }),
      view: (parts) => {
        const rows = pipe(
          files,
          Arr.map((file, index) => {
            const remove = html.button.children(`Remove ${file.name}`);
            return html.li.children(parts.remove(remove, index));
          }),
        );
        const pick = parts.trigger(html.button.children("Choose files"));
        const folder = parts.folderTrigger(html.button.children("Choose a folder"));
        return parts
          .root(html.div)
          .children(pick, folder, html.ul.children(...rows), html.output.children(reason));
      },
    }),
});

/** @hime5 dorvelin.stage.flows */
export const FLOWS = {
  pagination,
  stepper,
  timeline,
  button,
  scrollArea,
  fileDrop,
} as const;
