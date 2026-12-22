import { Array as Arr, Option, Schema, String as Str, pipe } from "effect";
import { UiSchema } from "effect/ui";
import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";

import { LIST_KEYS, shownActive } from "#/active-list/index.ts";
import { flag, only, said, stateless, truth } from "#/flag.ts";
import { shortcutAttribute, shortcutText } from "#/shortcut/index.ts";

import {
  CommandItem,
  entryAt,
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
  if (unfiltered || Str.isEmpty(query)) {
    return onPage(items, path);
  }
  return matchedCommands(underPage(items, path), query);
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
  return step.evolve({ query: "", active: stateless() }).emit(event);
};

const MOVE_KEYS = [
  LIST_KEYS.ArrowDown,
  LIST_KEYS.ArrowUp,
  LIST_KEYS.PageDown,
  LIST_KEYS.PageUp,
] as const;

/** @internal */
export const pressedKey = (
  { path = [] }: Props,
  { query }: Model,
  { key, composing }: Html.KeyPayload,
): Message | undefined => {
  if (composing) {
    return only(false, PaletteMessage.Entered());
  }
  if (Arr.contains(MOVE_KEYS, key)) {
    return PaletteMessage.Moved({ key });
  }
  if (key === "Enter") {
    return PaletteMessage.Entered();
  }
  const backs = key === "Escape" || (key === "Backspace" && query === "");
  return only(backs && Arr.isReadonlyArrayNonEmpty(path), PaletteMessage.Backed());
};

const shortcutAt = (props: Props, value: string): Option.Option<NonNullable<Entry["shortcut"]>> =>
  pipe(
    entryAt(props.items, value),
    Option.flatMap(({ shortcut }) => Option.fromUndefinedOr(shortcut)),
  );

/** @internal */
export const isClosed = ({ items }: Props, value: string): boolean =>
  pipe(
    entryAt(items, value),
    Option.exists(({ disabled }) => disabled === true),
  );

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
  "aria-disabled": said(isClosed(props, value)),
  "aria-keyshortcuts": pipe(
    shortcutAt(props, value),
    Option.map((keys) => shortcutAttribute(keys)),
    Option.getOrUndefined,
  ),
  "data-active": flag(value === active),
  "data-page": flag(hasPage(props.items, value)),
});

/** @internal */
export const shortcutShown = (props: Props, value: string): string =>
  pipe(
    shortcutAt(props, value),
    Option.map((keys) => shortcutText(keys)),
    Option.getOrElse(() => ""),
  );
