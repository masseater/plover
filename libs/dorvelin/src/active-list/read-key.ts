import { Array as Arr, Option, Predicate, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";
import type { Html } from "effect/ui/html";
import { ListNavigation, Typeahead } from "effect/ui/kit";
import type { DirectionProviderDirection } from "effect/ui/kit";

import { ONE } from "#/numbers.ts";

/**
 * @hime5 dorvelin.active-list.key-press
 * @internal
 */
export const KeyPress = UiSchema.TaggedEnum({
  All: {},
  Pick: { extend: Schema.Boolean },
  Move: { key: Schema.String, extend: Schema.Boolean },
  Write: { key: Schema.String },
});

/** @internal */
export type Press = typeof KeyPress.Type;

/**
 * @hime5 dorvelin.active-list.direction
 * @internal
 */
export interface Direction {
  readonly direction: DirectionProviderDirection;
}

/** @internal */
export const isRightToLeft = (read: Direction | undefined): boolean =>
  Predicate.isNotUndefined(read) && read.direction === "rtl";

/**
 * @hime5 dorvelin.active-list.key-rules
 * @internal
 */
export interface KeyRules {
  readonly typing: Typeahead.State;
  readonly multiple: boolean;
  readonly orientation: ListNavigation.Orientation;
  readonly sideways?: boolean;
}

/**
 * @hime5 dorvelin.active-list.list-keys
 * @internal
 */
export const LIST_KEYS = {
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  PageUp: "PageUp",
  PageDown: "PageDown",
  Home: "Home",
  End: "End",
} as const;

const PAGE_KEYS = [LIST_KEYS.PageUp, LIST_KEYS.PageDown] as const;

const SIDE_KEYS = [LIST_KEYS.ArrowLeft, LIST_KEYS.ArrowRight] as const;

const isMove = (key: string, { orientation, sideways = false }: KeyRules): boolean =>
  Arr.contains(PAGE_KEYS, key) ||
  (sideways && Arr.contains(SIDE_KEYS, key)) ||
  Predicate.isNotUndefined(ListNavigation.target(key, { at: 0, last: ONE, orientation }));

const barePress = (event: Html.KeyPayload, rules: KeyRules): Option.Option<Press> => {
  const { key, shift: extend } = event;
  if (key === "Enter" || (key === " " && !Typeahead.isTyping(rules.typing))) {
    return Option.some(KeyPress.Pick({ extend }));
  }
  if (isMove(key, rules)) {
    return Option.some(KeyPress.Move({ key, extend }));
  }
  return pipe(
    Option.liftPredicate(event, Typeahead.isPrintable),
    Option.map(() => KeyPress.Write({ key })),
  );
};

/** @internal */
export const readKey = (event: Html.KeyPayload, rules: KeyRules): Option.Option<Press> => {
  const { key, ctrl, meta, alt, composing } = event;
  if (alt || composing) {
    return Option.none();
  }
  if (ctrl || meta) {
    return pipe(
      Option.some(KeyPress.All()),
      Option.filter(() => rules.multiple && key === "a"),
    );
  }
  return barePress(event, rules);
};
