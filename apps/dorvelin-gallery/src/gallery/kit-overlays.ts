import {
  AlertDialog,
  ContextMenu,
  Dialog,
  Drawer,
  Menu,
  Popover,
  PreviewCard,
  Tooltip,
} from "@r_masseater/dorvelin";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";
import {
  DialogEvents,
  DrawerEvents,
  MenuEvents,
  PopoverEvents,
  PreviewCardEvents,
  TooltipEvents,
} from "effect/ui/kit";

import type { Built } from "#/gallery/built.ts";
import { opening, scene, unheard } from "#/scene.ts";

/** @hime5 dorvelin-gallery.dialog */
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

/** @hime5 dorvelin-gallery.alert-dialog */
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

/** @hime5 dorvelin-gallery.drawer */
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

/** @hime5 dorvelin-gallery.popover */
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

/** @hime5 dorvelin-gallery.preview-card */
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

/** @hime5 dorvelin-gallery.menu-items */
const ACTIONS = [
  { value: "copy", label: "Copy", shortcut: { key: "c", mod: true } },
  { value: "export", label: "Export", pending: true },
  { value: "remove", label: "Remove", disabled: true },
] as const;

/** @hime5 dorvelin-gallery.picking */
interface Picking {
  readonly open: boolean;
  readonly done: string;
}

/** @hime5 dorvelin-gallery.picked-action */
interface PickedAction {
  readonly value: string;
}

const picking = <Msg>(
  set: (next: Partial<Picking>) => Msg,
): Readonly<{ Picked: (picked: PickedAction) => Msg }> & ReturnType<typeof opening<Msg>> => ({
  ...opening(set),
  Picked: ({ value }) => set({ done: value, open: false }),
});

interface PoppedItems<Msg> {
  readonly done: string;
  readonly drawn: (action: (typeof ACTIONS)[number]) => Built<Msg, "div">;
}

interface PopupParts<Msg> {
  readonly positioner: (element: Built<Msg, "div">) => Built<Msg, "div">;
  readonly popup: (element: Built<Msg, "div">) => Built<Msg, "div">;
}

const poppedUp = <Msg>(
  html: Html.H<Msg>,
  { positioner, popup }: PopupParts<Msg>,
  { done, drawn }: PoppedItems<Msg>,
): Built<Msg, "div"> => {
  const items = pipe(ACTIONS, Arr.map(drawn));
  const list = popup(html.div.children(...items));
  return html.div.children(html.output.children(done), positioner(html.div.children(list)));
};

/** @hime5 dorvelin-gallery.menu */
const menu = scene({
  init: { open: false, done: "" },
  view: (html, { open, done }, set) =>
    Menu(html, {
      props: { open, items: ACTIONS, sheet: "(max-width: 480px)" },
      onEmit: (event) => MenuEvents.matchOrElse(event, picking(set), unheard),
      view: (parts) => {
        const list = poppedUp(html, parts, {
          done,
          drawn: ({ value, label }) => {
            const keys = parts.shortcut(html.span, value);
            return parts.item({ element: html.div.children(label, keys), value });
          },
        });
        return html.div.children(parts.trigger({ element: html.button.children("Actions") }), list);
      },
    }),
});

/** @hime5 dorvelin-gallery.context-menu */
const contextMenu = scene({
  init: { open: false, done: "" },
  view: (html, { open, done }, set) =>
    ContextMenu(html, {
      props: { open, items: ACTIONS },
      onEmit: (event) => MenuEvents.matchOrElse(event, picking(set), unheard),
      view: (parts) =>
        html.div.children(
          parts.trigger(html.div.children("report.pdf")),
          poppedUp(html, parts, {
            done,
            drawn: ({ value, label }) => parts.item({ element: html.div.children(label), value }),
          }),
        ),
    }),
});

/** @hime5 dorvelin-gallery.tooltip */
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

/** @hime5 dorvelin-gallery.shared-tooltip-state */
interface SharedTooltipState {
  readonly open: boolean;
  readonly triggerId: string | null;
}

/** @hime5 dorvelin-gallery.shared-tooltip */
const sharedTooltip = scene<SharedTooltipState>({
  init: { open: false, triggerId: "find" },
  view: (html, { open, triggerId }, set) =>
    Tooltip(html, {
      props: { open, triggerId, toggle: true, delay: 60_000 },
      onEmit: TooltipEvents.match({
        RequestedOpen: (asked) => set({ open: true, triggerId: asked.triggerId }),
        RequestedClose: () => set({ open: false }),
      }),
      view: (parts) => {
        const popup = parts.popup(html.div.children("Edit"));
        return html.div.children(
          parts.trigger(html.button.attr("id", "find").children("Find")),
          parts.trigger(html.button.attr("id", "replace").children("Replace")),
          parts.positioner(html.div.children(popup)),
        );
      },
    }),
});

/** @hime5 dorvelin-gallery.kit-overlays */
export const KIT_OVERLAYS = {
  dialog,
  alertDialog,
  drawer,
  popover,
  previewCard,
  menu,
  contextMenu,
  tooltip,
  sharedTooltip,
} as const;
