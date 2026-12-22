import { Array as Arr, Option, Schema, pipe } from "effect";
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
import { flag, said } from "#/flag.ts";
import { SheetFields, asSheet, sheetChanges } from "#/listbox-extras/index.ts";
import { Shortcut, shortcutAttribute, shortcutText } from "#/shortcut/index.ts";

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
  MatchedSheet: { matches: Schema.Boolean },
});

/** @hime5 dorvelin.menu.keyed */
type Keyed<Tag extends string> = View.PartTarget<Tag> & {
  readonly key: (key: string) => View.PartTarget<Tag>;
};

/** @hime5 dorvelin.menu.item-options */
interface ItemOptions<Element> {
  readonly element: Element;
  readonly value: string;
  readonly closeOnClick?: boolean | undefined;
}

const itemOf = (items: readonly Item[], value: string): Option.Option<Item> =>
  pipe(
    items,
    Arr.findFirst((item) => item.value === value),
  );

const shortcutOf = (items: readonly Item[], value: string): Option.Option<typeof Shortcut.Type> =>
  pipe(
    itemOf(items, value),
    Option.flatMap(({ shortcut }) => Option.fromUndefinedOr(shortcut)),
  );

/** @hime5 dorvelin.menu.shortcut-hint */
const SHORTCUT_HINT = { "aria-hidden": "true", "data-shortcut": "" } as const;

const shortcutShown = (items: readonly Item[], value: string): string =>
  pipe(
    shortcutOf(items, value),
    Option.map((shortcut) => shortcutText(shortcut)),
    Option.getOrElse(() => ""),
  );

const itemAttributes = (
  items: readonly Item[],
  value: string,
): {
  readonly "aria-busy": "true" | undefined;
  readonly "aria-keyshortcuts": string | undefined;
  readonly "data-pending": "" | undefined;
} => {
  const pending = pipe(
    itemOf(items, value),
    Option.exists((item) => item.pending === true),
  );
  return {
    "aria-busy": said(pending),
    "aria-keyshortcuts": pipe(
      shortcutOf(items, value),
      Option.map((keys) => shortcutAttribute(keys)),
      Option.getOrUndefined,
    ),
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
  model: Schema.Struct({ sheet: Schema.Boolean }),
  message: MenuMessage,
  events: KitMenuEvents,
  restore: false,
}).make({
  init: () => ({ sheet: false }),
  update: {
    Asked: (step, { event }) => step.emit(event),
    MatchedSheet: (step, { matches }) => step.evolve({ sheet: matches }),
  },
  subscriptions: ({ props }) =>
    sheetChanges(props.sheet, (matches) => MenuMessage.MatchedSheet({ matches })),
  parts: (part, { sheet }) => {
    const { items, sheet: _query, ...props } = part.props;
    const marked = part.part("div", (element, value: string) =>
      element.attrs(itemAttributes(items, value)),
    );
    const linked = part.part("a", (element, value: string) =>
      element.attrs(itemAttributes(items, value)),
    );
    const keys = part.part("span", (element, value: string) =>
      element.attrs(SHORTCUT_HINT).children(shortcutShown(items, value)),
    );
    return part.child(KitMenu, {
      props: { ...props, items: kitItems(items) },
      onEmit: (event) => MenuMessage.Asked({ event }),
      parts: (menu) => ({
        ...menu,
        sheet,
        popup: part.part(menu.popup, (element) => asSheet(element, sheet)),
        item: View.wrapPart(
          marked,
          <Element extends Keyed<"div">>(
            options: ItemOptions<Element>,
          ): ReturnType<Element["attr"]> => marked(menu.item(options), options.value),
        ),
        linkItem: View.wrapPart(
          linked,
          <Element extends Keyed<"a">>(
            options: ItemOptions<Element>,
          ): ReturnType<Element["attr"]> => linked(menu.linkItem(options), options.value),
        ),
        checkboxItem: View.wrapPart(
          marked,
          <Element extends Keyed<"div">>(
            options: ItemOptions<Element>,
          ): ReturnType<Element["attr"]> => marked(menu.checkboxItem(options), options.value),
        ),
        radioItem: View.wrapPart(
          marked,
          <Element extends Keyed<"div">>(
            options: ItemOptions<Element>,
          ): ReturnType<Element["attr"]> => marked(menu.radioItem(options), options.value),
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
