import { Array as Arr, Option, Predicate, Schema, Struct, pipe } from "effect";
import { UiSchema } from "effect/ui";
import type { Component } from "effect/ui";
import { Positioning } from "effect/ui/kit";

import { shownActive, steppedTo } from "#/active-list/index.ts";
import { CommandItem, matchedCommands } from "#/command-palette/index.ts";
import { flag, said, stateless, truth } from "#/flag.ts";
import { KEY } from "#/keys.ts";
import { ONE } from "#/numbers.ts";

import { Writing } from "./watch-trigger.ts";
import type { TriggerTold } from "./watch-trigger.ts";

/**
 * @hime5 dorvelin.trigger-menu.source
 * @stability experimental
 */
export const TriggerSource = Schema.Struct({
  mark: Schema.String,
  items: Schema.Array(CommandItem),
  busy: Schema.optional(Schema.Boolean),
  unfiltered: Schema.optional(Schema.Boolean),
});

/**
 * @hime5 dorvelin.trigger-menu.props
 * @stability experimental
 */
export const TriggerMenuProps = Schema.Struct({
  sources: Schema.Array(TriggerSource),
  label: Schema.optional(Schema.String),
  ...Positioning.PositionerFields,
});

/** @internal */
export type Props = typeof TriggerMenuProps.Type;

/** @hime5 dorvelin.trigger-menu.stretch */
const Stretch = Schema.Struct({ start: Schema.Finite, end: Schema.Finite });

/**
 * @hime5 dorvelin.trigger-menu.events
 * @stability experimental
 */
export const TriggerMenuEvents = UiSchema.TaggedEnum({
  Picked: { mark: Schema.String, value: Schema.String, at: Schema.NullOr(Stretch) },
  Searched: { mark: Schema.String, query: Schema.String },
});

/** @stability experimental */
export const triggerMenuEvents = (): typeof TriggerMenuEvents => TriggerMenuEvents;

/**
 * @hime5 dorvelin.trigger-menu.model
 * @internal
 */
export const TriggerModel = Schema.Struct({
  writing: Schema.NullOr(Writing),
  closed: Schema.Boolean,
  active: Schema.NullOr(Schema.String),
  picks: Schema.Finite,
});

/** @internal */
export type Model = typeof TriggerModel.Type;

/**
 * @hime5 dorvelin.trigger-menu.message
 * @internal
 */
export const TriggerMessage = UiSchema.TaggedEnum({
  Wrote: { writing: Schema.NullOr(Writing) },
  Keyed: { key: Schema.String },
  Pressed: { value: Schema.String },
  Held: {},
  Placed: { placement: Positioning.Placement },
});

/** @internal */
export type Step = Component.Update<
  Model,
  typeof TriggerMessage.Type,
  typeof TriggerMenuEvents.Type,
  Props
>;

/** @internal */
export type Stepped = ReturnType<Step["emit"]>;

/** @internal */
export type Entry = typeof CommandItem.Type;

/** @internal */
export const sourceOf = (
  { sources }: Props,
  { writing, closed }: Model,
): Option.Option<typeof TriggerSource.Type> =>
  pipe(
    sources,
    Arr.findFirst(({ mark }) => !closed && Predicate.isNotNull(writing) && writing.mark === mark),
  );

/** @internal */
export const listed = (props: Props, model: Model): readonly Entry[] =>
  pipe(
    sourceOf(props, model),
    Option.map(({ items, unfiltered = false }) => {
      if (unfiltered || Predicate.isNull(model.writing)) {
        return items;
      }
      return matchedCommands(items, model.writing.query);
    }),
    Option.getOrElse(() => []),
  );

/** @internal */
export const activeIn = (props: Props, model: Model): Option.Option<string> =>
  shownActive(listed(props, model), model.active, []);

/** @internal */
export const picking = (step: Step, value: string): Stepped => {
  const { writing, picks } = step.model;
  if (Predicate.isNull(writing)) {
    return step.evolve({});
  }
  const at = pipe(writing, Struct.pick(["start", "end"]));
  return step
    .evolve({ writing: stateless(), active: stateless(), picks: picks + ONE })
    .emit(TriggerMenuEvents.Picked({ mark: writing.mark, value, at }));
};

/** @internal */
export const wrote = (step: Step, writing: typeof Writing.Type | null): Stepped => {
  const { model } = step;
  if (Predicate.isNull(writing)) {
    return step.evolve({ writing, closed: false, active: stateless() });
  }
  const { mark, query, start } = writing;
  const before = model.writing;
  const isSame = Predicate.isNotNull(before) && before.start === start && before.mark === mark;
  if (isSame && before.query === query) {
    return step.evolve({ writing });
  }
  return step
    .evolve({ writing, closed: isSame && model.closed, active: stateless() })
    .emit(TriggerMenuEvents.Searched({ mark, query }));
};

/** @internal */
export const keyed = (step: Step, key: string): Stepped => {
  if (key === KEY.Escape) {
    return step.evolve({ closed: true });
  }
  const from = Option.getOrNull(activeIn(step.props, step.model));
  if (Predicate.isNotNull(from) && (key === KEY.Enter || key === KEY.Tab)) {
    return picking(step, from);
  }
  const next = steppedTo(listed(step.props, step.model), { from, key, orientation: "vertical" });
  return step.evolve({ active: Option.getOrElse(next, () => from) });
};

/** @internal */
export const heard = (told: TriggerTold): typeof TriggerMessage.Type => {
  if (Predicate.hasProperty(told, "key")) {
    return TriggerMessage.Keyed({ key: told.key });
  }
  return TriggerMessage.Wrote({ writing: told.writing });
};

/** @internal */
export const isClosed = (items: readonly Entry[], value: string): boolean =>
  pipe(
    items,
    Arr.some((item) => item.value === value && item.disabled === true),
  );

/** @internal */
export const placing = (props: Props, model: Model, field: string): Positioning.TrackPositionArgs =>
  Positioning.trackArgs(props, {
    side: "bottom",
    anchorSelector: `[data-trigger-field="${field}"]`,
    anchorRect: pipe(
      Option.fromNullOr(model.writing),
      Option.map(({ rect }) => rect),
      Option.getOrNull,
    ),
  });

/** @internal */
export const itemMarks = (
  rows: readonly Entry[],
  { value, active }: Readonly<{ value: string; active: string | null }>,
): Readonly<{
  role: "option";
  "aria-selected": ReturnType<typeof truth>;
  "aria-disabled": "true" | undefined;
  "data-active": "" | undefined;
}> => ({
  role: "option",
  "aria-selected": truth(value === active),
  "aria-disabled": said(isClosed(rows, value)),
  "data-active": flag(value === active),
});
