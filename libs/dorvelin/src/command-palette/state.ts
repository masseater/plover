import {
  Function,
  Option,
  Array as Arr,
  Boolean as Bool,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { UiSchema } from "effect/ui";
import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";

import { isClosed, shownActive } from "#/active-list/index.ts";
import { flags, only, spoken, truth } from "#/flag.ts";
import { KEY } from "#/keys.ts";
import { shortcutOf } from "#/shortcut/index.ts";

import {
  CommandItem,
  groupedCommands,
  hasPage,
  matchedCommands,
  onPage,
  underPage,
  pathTo,
} from "./entries.ts";
import type { Entry } from "./entries.ts";

/**
 * @hime5 dorvelin.command-palette.props
 * @stability experimental
 */
export const CommandPaletteProps = Schema.Struct({
  items: Schema.Array(CommandItem),
  path: Schema.String.pipe(Schema.Array, Schema.optional),
  label: Schema.optional(Schema.String),
  busy: Schema.optional(Schema.Boolean),
  unfiltered: Schema.optional(Schema.Boolean),
});

/** @internal */
export type Props = typeof CommandPaletteProps.Type;

/**
 * @hime5 dorvelin.command-palette.events
 * @stability experimental
 */
export const CommandPaletteEvents = UiSchema.TaggedEnum({
  Picked: { value: Schema.String },
  RequestedPath: { path: Schema.Array(Schema.String) },
  Searched: { query: Schema.String },
});

/** @stability experimental */
export const commandPaletteEvents = (): typeof CommandPaletteEvents => CommandPaletteEvents;

/** @internal */
export type Event = typeof CommandPaletteEvents.Type;

/**
 * @hime5 dorvelin.command-palette.model
 * @internal
 */
export const PaletteModel = Schema.Struct({
  query: Schema.String,
  active: Schema.NullOr(Schema.String),
});

/** @internal */
export type Model = typeof PaletteModel.Type;

/**
 * @hime5 dorvelin.command-palette.message
 * @internal
 */
export const PaletteMessage = UiSchema.TaggedEnum({
  Typed: { query: Schema.String },
  Moved: { key: Schema.String },
  Pressed: { value: Schema.String },
  Hovered: { value: Schema.String },
  Entered: {},
  Backed: {},
});

/** @internal */
export type Message = typeof PaletteMessage.Type;

/** @internal */
export const listed = (
  { items, path = [], unfiltered = false }: Props,
  query: string,
): readonly Entry[] => {
  const matched = Bool.match(unfiltered || Str.isEmpty(query), {
    onTrue: () => onPage(items, path),
    onFalse: () => matchedCommands(underPage(items, path), query),
  });
  return pipe(
    groupedCommands(matched),
    Arr.flatMap((group) => group.items),
  );
};

/** @internal */
export const activeIn = (props: Props, { query, active }: Model): Option.Option<string> =>
  shownActive(listed(props, query), active, []);

/** @internal */
export const eventFor = ({ items }: Props, value: string): Event => {
  if (hasPage(items, value)) {
    return CommandPaletteEvents.RequestedPath({ path: [...pathTo(items, value), value] });
  }
  return CommandPaletteEvents.Picked({ value });
};

/**
 * @hime5 dorvelin.command-palette.step
 * @internal
 */
export type Step = Component.Update<Model, Message, Event, Props>;

/** @internal */
export const picking = (step: Step, value: string): ReturnType<Step["emit"]> => {
  const event = eventFor(step.props, value);
  if (CommandPaletteEvents.guards.Picked(event)) {
    return step.emit(event);
  }
  return step.evolve({ query: "", active: Function.constNull() }).emit(event);
};

const MOVE_KEYS = [KEY.ArrowDown, KEY.ArrowUp, KEY.PageDown, KEY.PageUp] as const;

/** @internal */
export const pressedKey = (
  { path = [] }: Props,
  { query }: Model,
  { key, composing }: Html.KeyPayload,
): Option.Option<Message> => {
  if (composing) {
    return Option.none();
  }
  if (Arr.contains(MOVE_KEYS, key)) {
    return Option.some(PaletteMessage.Moved({ key }));
  }
  if (key === KEY.Enter) {
    return Option.some(PaletteMessage.Entered());
  }
  const backs = key === KEY.Escape || (key === KEY.Backspace && query === "");
  return only(backs && Arr.isReadonlyArrayNonEmpty(path), PaletteMessage.Backed());
};

/**
 * @hime5 dorvelin.command-palette.item-place
 * @internal
 */
export interface ItemPlace {
  readonly value: string;
  readonly active: string | null;
}

/** @internal */
export const itemMarks = (
  props: Props,
  { value, active }: ItemPlace,
): Readonly<
  Record<"aria-keyshortcuts" | "data-active" | "data-page", string | undefined> & {
    role: "option";
    "aria-selected": ReturnType<typeof truth>;
    "aria-disabled": "true" | undefined;
  }
> => ({
  role: "option",
  "aria-selected": truth(value === active),
  ...spoken({ "aria-disabled": isClosed(props.items, value) }),
  "aria-keyshortcuts": shortcutOf(props.items, value).attribute,
  ...flags({ "data-active": value === active, "data-page": hasPage(props.items, value) }),
});
