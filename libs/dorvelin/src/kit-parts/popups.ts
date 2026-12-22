import { Array as Arr, Predicate, Schema, pipe } from "effect";
import {
  Collapsible as KitCollapsible,
  CollapsibleEvents as KitCollapsibleEvents,
  ContextMenu as KitContextMenu,
  MenuEvents as KitMenuEvents,
  NavigationMenu as KitNavigationMenu,
  NavigationMenuEvents as KitNavigationMenuEvents,
  Popover as KitPopover,
  PopoverEvents as KitPopoverEvents,
  PreviewCard as KitPreviewCard,
  PreviewCardEvents as KitPreviewCardEvents,
} from "effect/ui/kit";
import type { ContextMenuProps as KitContextMenuProps } from "effect/ui/kit";

import {
  NO_TRIGGER,
  choiceIn,
  openFace,
  opens,
  popupDoor,
  shownIn,
} from "#/describe-choices/index.ts";
import { describeAs, describePart, sets, takes } from "#/describe-part/index.ts";
import type { PartDescriptor } from "#/describe-part/index.ts";

/** @stability experimental */
export const Collapsible = describePart(KitCollapsible, {
  kind: "collapsible",
  anchors: ["root", "trigger"],
  face: openFace,
  actions: {
    set: sets("Open or close it.", Schema.Boolean, (_props, open) =>
      KitCollapsibleEvents.Toggled({ open, reason: "trigger-press" }),
    ),
  },
  doors: popupDoor,
});

/** @stability experimental */
export const Popover = describePart(KitPopover, {
  kind: "popover",
  anchors: ["trigger", "popup"],
  face: openFace,
  actions: {
    set: opens(
      ({ triggerId = NO_TRIGGER }) =>
        KitPopoverEvents.RequestedOpen({ triggerId, reason: "trigger-press" }),
      () => KitPopoverEvents.RequestedClose({ reason: "close-press" }),
    ),
  },
  doors: popupDoor,
});

/** @stability experimental */
export const PreviewCard = describePart(KitPreviewCard, {
  kind: "preview-card",
  anchors: ["trigger", "popup"],
  face: openFace,
  actions: {
    set: opens(
      ({ triggerId = NO_TRIGGER }) =>
        KitPreviewCardEvents.RequestedOpen({ triggerId, reason: "trigger-focus" }),
      () => KitPreviewCardEvents.RequestedClose({ reason: "escape-key" }),
    ),
  },
  doors: popupDoor,
});

/** @hime5 dorvelin.kit-parts.context-menu-descriptor */
const CONTEXT_MENU: PartDescriptor<KitContextMenuProps, KitMenuEvents> = {
  kind: "context-menu",
  anchors: ["trigger", "popup"],
  items: ["item"],
  face: (props) => ({ ...openFace(props), options: props.items }),
  actions: {
    pick: takes("Pick one item, open or closed.", Schema.String, (props, value) =>
      choiceIn(props.items, value, (picked) => KitMenuEvents.Picked({ value: picked })),
    ),
    set: opens(
      () => KitMenuEvents.RequestedOpen({ reason: "trigger-press", triggerId: NO_TRIGGER }),
      () => KitMenuEvents.RequestedClose({ reason: "escape-key" }),
    ),
  },
  doors: popupDoor,
};

/** @stability experimental */
export const ContextMenu = describeAs(KitContextMenu, CONTEXT_MENU);

/** @stability experimental */
export const NavigationMenu = describePart(KitNavigationMenu, {
  kind: "navigation-menu",
  anchors: ["root"],
  items: ["trigger"],
  face: (props, element) => ({
    value: props.value,
    open: Predicate.isNotNull(props.value),
    options: shownIn(element, "trigger"),
  }),
  actions: {
    set: sets("Open one menu, or null to close.", Schema.NullOr(Schema.String), (_props, value) => {
      if (Predicate.isNull(value)) {
        return KitNavigationMenuEvents.RequestedClose({ reason: "escape-key" });
      }
      return KitNavigationMenuEvents.RequestedOpen({ value, reason: "trigger-press" });
    }),
  },
  doors: ({ value: shown }, element) =>
    pipe(
      shownIn(element, "trigger"),
      Arr.filter(({ value }) => value !== shown),
      Arr.map(({ value, label = value }) => ({
        label,
        open: { action: "set", value },
        close: { action: "set", value: shown },
      })),
    ),
});
