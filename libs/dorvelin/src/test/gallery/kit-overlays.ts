import { Array as Arr, pipe } from "effect";
import {
  DialogEvents,
  DrawerEvents,
  MenuEvents,
  PopoverEvents,
  PreviewCardEvents,
} from "effect/ui/kit";

import { AlertDialog, Dialog } from "#/dialog/index.ts";
import { Drawer } from "#/drawer/index.ts";
import { ContextMenu, Popover, PreviewCard } from "#/kit-parts/index.ts";
import { Menu } from "#/menu/index.ts";
import { opening, scene, unheard } from "#/test/scene.ts";
import { Tooltip } from "#/tooltip/index.ts";

/** @hime5 dorvelin.stage.dialog */
const dialog = scene({
  init: { open: false, pending: false },
  view: (html, { open, pending }, set) =>
    Dialog(html, {
      props: { open, pending },
      onEmit: (event) =>
        DialogEvents.matchOrElse(
          event,
          { ...opening(set), RequestedClose: () => set({ open: pending }) },
          unheard,
        ),
      view: (parts) => {
        const title = parts.title(html.h2.children("Rename"));
        const work = html.button.on("click", set({ pending: !pending })).children("Work");
        const close = parts.close(html.button.children("Close"));
        const popup = parts.popup(html.div.children(title, work, close));
        const portal = parts.portal(html.div.children(parts.backdrop(html.div), popup));
        return html.div.children(parts.trigger(html.button.children("Open")), portal);
      },
    }),
});

/** @hime5 dorvelin.stage.alert-dialog */
const alertDialog = scene({
  init: { open: false },
  view: (html, { open }, set) =>
    AlertDialog(html, {
      props: { open },
      onEmit: (event) => DialogEvents.matchOrElse(event, opening(set), unheard),
      view: (parts) => {
        const title = parts.title(html.h2.children("Leave without saving?"));
        const close = parts.close(html.button.children("Stay"));
        const popup = parts.popup(html.div.children(title, close));
        const portal = parts.portal(html.div.children(parts.backdrop(html.div), popup));
        return html.div.children(parts.trigger(html.button.children("Leave")), portal);
      },
    }),
});

/** @hime5 dorvelin.stage.drawer */
const drawer = scene({
  init: { open: false },
  view: (html, { open }, set) =>
    Drawer(html, {
      props: { open, swipeDirection: "down", themeColor: "#101010", spring: { stiffness: 300 } },
      onEmit: (event) => DrawerEvents.matchOrElse(event, opening(set), unheard),
      view: (parts) => {
        const title = parts.title(html.h2.children("Filters"));
        const close = parts.close(html.button.children("Done"));
        const popup = parts.popup(html.div.children(parts.stretched(html.div), title, close));
        const portal = parts.portal(html.div.children(parts.backdrop(html.div), popup));
        return html.div.children(parts.trigger(html.button.children("Filter")), portal);
      },
    }),
});

/** @hime5 dorvelin.stage.popover */
const popover = scene({
  init: { open: false },
  view: (html, { open }, set) =>
    Popover(html, {
      props: { open },
      onEmit: (event) => PopoverEvents.matchOrElse(event, opening(set), unheard),
      view: (parts) => {
        const title = parts.title(html.h2.children("Sharing"));
        const popup = parts.popup(html.div.children(title));
        const trigger = parts.trigger({ element: html.button.children("Share") });
        return html.div.children(trigger, parts.positioner(html.div.children(popup)));
      },
    }),
});

/** @hime5 dorvelin.stage.preview-card */
const previewCard = scene({
  init: { open: false },
  view: (html, { open }, set) =>
    PreviewCard(html, {
      props: { open },
      onEmit: (event) => PreviewCardEvents.matchOrElse(event, opening(set), unheard),
      view: (parts) => {
        const popup = parts.popup(html.div.children("A framework"));
        const link = html.a.attr("href", "#effect").children("Effect");
        return html.div.children(
          parts.trigger({ element: link }),
          parts.positioner(html.div.children(popup)),
        );
      },
    }),
});

/** @hime5 dorvelin.stage.menu-items */
const ACTIONS = [
  { value: "copy", label: "Copy", shortcut: { key: "c", mod: true } },
  { value: "export", label: "Export", pending: true },
  { value: "remove", label: "Remove", disabled: true },
] as const;

/** @hime5 dorvelin.stage.picking */
interface Picking {
  readonly open: boolean;
  readonly done: string;
}

/** @hime5 dorvelin.stage.picked-action */
interface PickedAction {
  readonly value: string;
}

const picking = <Msg>(
  set: (next: Partial<Picking>) => Msg,
): Readonly<{ Picked: (picked: PickedAction) => Msg }> => ({
  Picked: ({ value }) => set({ done: value, open: false }),
});

/** @hime5 dorvelin.stage.menu */
const menu = scene({
  init: { open: false, done: "" },
  view: (html, { open, done }, set) =>
    Menu(html, {
      props: { open, items: ACTIONS, sheet: "(max-width: 480px)" },
      onEmit: (event) =>
        MenuEvents.matchOrElse(event, { ...opening(set), ...picking(set) }, unheard),
      view: (parts) => {
        const items = pipe(
          ACTIONS,
          Arr.map(({ value, label }) => {
            const keys = parts.shortcut(html.span, value);
            return parts.item({ element: html.div.children(label, keys), value });
          }),
        );
        const popup = parts.popup(html.div.children(...items));
        return html.div.children(
          parts.trigger({ element: html.button.children("Actions") }),
          html.output.children(done),
          parts.positioner(html.div.children(popup)),
        );
      },
    }),
});

/** @hime5 dorvelin.stage.context-menu */
const contextMenu = scene({
  init: { open: false, done: "" },
  view: (html, { open, done }, set) =>
    ContextMenu(html, {
      props: { open, items: ACTIONS },
      onEmit: (event) =>
        MenuEvents.matchOrElse(event, { ...opening(set), ...picking(set) }, unheard),
      view: (parts) => {
        const items = pipe(
          ACTIONS,
          Arr.map(({ value, label }) => parts.item({ element: html.div.children(label), value })),
        );
        const popup = parts.popup(html.div.children(...items));
        return html.div.children(
          parts.trigger(html.div.children("report.pdf")),
          html.output.children(done),
          parts.positioner(html.div.children(popup)),
        );
      },
    }),
});

/** @hime5 dorvelin.stage.tooltip */
const tooltip = scene({
  init: { open: false },
  view: (html, { open }, set) =>
    Tooltip(html, {
      props: { open, toggle: true, shortcut: { key: "k", mod: true } },
      onEmit: opening(set),
      view: (parts) => {
        const popup = parts.popup(html.div.children("Search", parts.shortcut(html.kbd)));
        return html.div.children(
          parts.trigger(html.button.children("Find")),
          parts.positioner(html.div.children(popup)),
        );
      },
    }),
});

/** @hime5 dorvelin.stage.kit-overlays */
export const KIT_OVERLAYS = {
  dialog,
  alertDialog,
  drawer,
  popover,
  previewCard,
  menu,
  contextMenu,
  tooltip,
} as const;
