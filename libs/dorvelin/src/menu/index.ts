import { Array as Arr, Schema, pipe } from "effect";
import { UiSchema, View } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  Menu as KitMenu,
  MenuEvents as KitMenuEvents,
  MenuItem as KitMenuItem,
  MenuProps as KitMenuProps,
} from "effect/ui/kit";

import { NO_TRIGGER, choiceIn, openFace, opens, popupDoor } from "#/describe-choices/index.ts";
import { describePart, takes } from "#/describe-part/index.ts";
import { flag, said, stateless, truth } from "#/flag.ts";
import type { Keyed, PickedItem } from "#/keyed-item.ts";
import { SheetBelow, SheetFields } from "#/sheet/index.ts";
import { Shortcut, shortcutOf } from "#/shortcut/index.ts";

/**
 * @hime5 dorvelin.menu.item
 * @stability experimental
 */
export const MenuItem = Schema.Struct({
  ...KitMenuItem.fields,
  pending: Schema.optional(Schema.Boolean),
  shortcut: Schema.optional(Shortcut),
});

type Item = typeof MenuItem.Type;

/**
 * @hime5 dorvelin.menu.props
 * @stability experimental
 */
export const MenuProps = Schema.Struct({
  ...KitMenuProps.fields,
  ...SheetFields,
  items: Schema.Array(MenuItem),
});

/** @hime5 dorvelin.menu.message */
const MenuMessage = UiSchema.TaggedEnum({
  Asked: { event: KitMenuEvents },
});

interface ItemOptions<Element> extends PickedItem<Element> {
  readonly closeOnClick?: boolean | undefined;
}

/** @hime5 dorvelin.menu.shortcut-hint */
const SHORTCUT_HINT = { "aria-hidden": truth(true), "data-shortcut": "" };

const itemAttributes = (
  items: readonly Item[],
  value: string,
): {
  readonly "aria-busy": "true" | undefined;
  readonly "aria-keyshortcuts": string | undefined;
  readonly "data-pending": "" | undefined;
} => {
  const pending = pipe(
    items,
    Arr.some((item) => item.value === value && item.pending === true),
  );
  return {
    "aria-busy": said(pending),
    "aria-keyshortcuts": shortcutOf(items, value).attribute,
    "data-pending": flag(pending),
  };
};

const kitItems = (items: readonly Item[]): readonly KitMenuItem[] =>
  pipe(
    items,
    Arr.map(({ value, label, checked, disabled, pending }) => ({
      value,
      label,
      checked,
      disabled: disabled === true || pending === true,
    })),
  );

/** @hime5 dorvelin.menu.headless */
const Headless = Html.component({
  name: "DorvelinMenu",
  props: MenuProps,
  model: Schema.Null,
  message: MenuMessage,
  events: KitMenuEvents,
  restore: false,
}).make({
  init: stateless,
  update: { Asked: (step, { event }) => step.emit(event) },
  parts: (part) => {
    const { items, sheet, ...props } = part.props;
    const marked = part.part("div", (element, value: string) =>
      element.attrs(itemAttributes(items, value)),
    );
    const linked = part.part("a", (element, value: string) =>
      element.attrs(itemAttributes(items, value)),
    );
    const keys = part.part("span", (element, value: string) =>
      element.attrs(SHORTCUT_HINT).children(shortcutOf(items, value).text),
    );
    return part.child(KitMenu, {
      props: { ...props, items: kitItems(items) },
      onEmit: (event) => MenuMessage.Asked({ event }),
      parts: (menu) => ({
        ...menu,
        popup: part.part(menu.popup, (element) => element.onMount(SheetBelow({ sheet }))),
        item: View.wrapPart(
          marked,
          <Element extends Keyed>(options: ItemOptions<Element>): ReturnType<Element["attr"]> =>
            marked(menu.item(options), options.value),
        ),
        linkItem: View.wrapPart(
          linked,
          <Element extends Keyed<"a">>(
            options: ItemOptions<Element>,
          ): ReturnType<Element["attr"]> => linked(menu.linkItem(options), options.value),
        ),
        checkboxItem: View.wrapPart(
          marked,
          <Element extends Keyed>(options: ItemOptions<Element>): ReturnType<Element["attr"]> =>
            marked(menu.checkboxItem(options), options.value),
        ),
        radioItem: View.wrapPart(
          marked,
          <Element extends Keyed>(options: ItemOptions<Element>): ReturnType<Element["attr"]> =>
            marked(menu.radioItem(options), options.value),
        ),
        shortcut: keys,
      }),
    });
  },
});

/** @stability experimental */
export const Menu = describePart(Headless, {
  kind: "menu",
  anchors: ["trigger", "submenuTrigger", "popup"],
  items: ["item", "linkItem", "checkboxItem", "radioItem"],
  face: (props) => ({ ...openFace(props), options: kitItems(props.items) }),
  actions: {
    pick: takes("Pick one item, open or closed.", Schema.String, (props, value) =>
      choiceIn(kitItems(props.items), value, (picked) => KitMenuEvents.Picked({ value: picked })),
    ),
    set: opens(
      ({ triggerId = NO_TRIGGER }) =>
        KitMenuEvents.RequestedOpen({ reason: "trigger-press", triggerId }),
      () => KitMenuEvents.RequestedClose({ reason: "escape-key" }),
    ),
  },
  doors: popupDoor,
});
