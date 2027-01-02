import { Array as Arr, Option, Predicate, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";
import type { Component } from "effect/ui";
import { Typeahead } from "effect/ui/kit";

import {
  ActiveModel,
  KeyPress,
  between,
  shownActive,
  steppedTo,
  switched,
  typedTo,
} from "#/active-list/index.ts";
import type { Picking } from "#/active-list/index.ts";
import { DropPlace, RowMove } from "#/behaviors/index.ts";
import { KEY } from "#/keys.ts";

import { TreeItems, checkedWith, isUnloaded, itemNamed, rowsOf } from "./rows.ts";
import type { TreeRow } from "./rows.ts";

/** @hime5 dorvelin.tree.row-values */
const RowValues = Schema.Array(Schema.String);

/**
 * @hime5 dorvelin.tree.props
 * @stability experimental
 */
export const TreeProps = Schema.Struct({
  items: TreeItems,
  expanded: RowValues,
  value: Schema.optional(RowValues),
  multiple: Schema.optional(Schema.Boolean),
  checked: Schema.optional(RowValues),
  loading: Schema.optional(RowValues),
  movable: Schema.optional(Schema.Boolean),
  label: Schema.optional(Schema.String),
  disabled: Schema.optional(Schema.Boolean),
});

/** @internal */
export type Props = typeof TreeProps.Type;

/**
 * @hime5 dorvelin.tree.events
 * @stability experimental
 */
export const TreeEvents = UiSchema.TaggedEnum({
  Toggled: { value: Schema.String, open: Schema.Boolean },
  RequestedChildren: { value: Schema.String },
  Picked: { value: RowValues },
  Checked: { checked: RowValues },
  Moved: { id: Schema.String, target: Schema.String, place: DropPlace },
});

/** @stability experimental */
export const treeEvents = (): typeof TreeEvents => TreeEvents;

/** @internal */
export type Event = typeof TreeEvents.Type;

/**
 * @hime5 dorvelin.tree.model
 * @internal
 */
export const TreeModel = Schema.Struct({
  ...ActiveModel.fields,
  drop: Schema.NullOr(RowMove),
});

/**
 * @hime5 dorvelin.tree.message
 * @internal
 */
export const TreeMessage = UiSchema.TaggedEnum({
  Keyed: { press: KeyPress, rtl: Schema.Boolean },
  Pressed: { value: Schema.String, extend: Schema.Boolean, add: Schema.Boolean },
  PressedToggle: { value: Schema.String },
  PressedCheck: { value: Schema.String },
  Dragged: { move: RowMove },
  Rested: {},
});

/** @internal */
export type Step = Component.Update<
  typeof TreeModel.Type,
  typeof TreeMessage.Type,
  typeof TreeEvents.Type,
  Props
>;

/** @internal */
export type Stepped = ReturnType<Step["emit"]>;

/** @internal */
export const shownRows = ({ items, expanded, checked = [] }: Props): readonly TreeRow[] =>
  rowsOf(items, expanded, checked);

/** @internal */
export const activeRow = (props: Props, active: string | null): Option.Option<TreeRow> => {
  const rows = shownRows(props);
  return pipe(
    shownActive(rows, active, props.value ?? []),
    Option.flatMap((value) =>
      pipe(
        rows,
        Arr.findFirst((row) => row.value === value),
      ),
    ),
  );
};

/** @internal */
export const toggledEvents = (props: Props, value: string, open: boolean): readonly Event[] => {
  const toggled = TreeEvents.Toggled({ value, open });
  const isWaiting = pipe(itemNamed(props.items, value), Option.exists(isUnloaded));
  if (open && isWaiting) {
    return [toggled, TreeEvents.RequestedChildren({ value })];
  }
  return [toggled];
};

const toggling = (step: Step, { value, open }: Pick<TreeRow, "value" | "open">): Stepped =>
  step.evolve({ active: value }).emit(...toggledEvents(step.props, value, !open));

/** @internal */
export const checking = (step: Step, value: string): Stepped => {
  const { items, checked = [] } = step.props;
  return pipe(
    checkedWith(items, checked, value),
    Option.match({
      onNone: () => step.evolve({}),
      onSome: (next) => step.evolve({ active: value }).emit(TreeEvents.Checked({ checked: next })),
    }),
  );
};

/**
 * @hime5 dorvelin.tree.picking
 * @internal
 */
export interface TreePicking extends Picking {
  readonly add: boolean;
}

/** @internal */
export const picking = (
  step: Step,
  { value, extend, add, anchor = step.model.anchor }: TreePicking,
): Stepped => {
  const { multiple = false, value: held = [] } = step.props;
  if (multiple && extend) {
    const range = between(shownRows(step.props), anchor, value);
    return step.evolve({ active: value, anchor }).emit(TreeEvents.Picked({ value: range }));
  }
  const next = step.evolve({ active: value, anchor: value });
  if (multiple && add) {
    return next.emit(TreeEvents.Picked({ value: switched(held, value) }));
  }
  return next.emit(TreeEvents.Picked({ value: [value] }));
};

const chosen = (step: Step, extend: boolean): Stepped =>
  pipe(
    activeRow(step.props, step.model.active),
    Option.match({
      onNone: () => step.evolve({}),
      onSome: ({ value }) => {
        if (Predicate.isNotUndefined(step.props.checked)) {
          return checking(step, value);
        }
        return picking(step, { value, extend, add: true });
      },
    }),
  );

const inward = (step: Step, row: TreeRow): Stepped => {
  if (row.branch && !row.open) {
    return toggling(step, row);
  }
  const child = pipe(
    shownRows(step.props),
    Arr.findFirst(({ parent }) => row.open && parent === row.value),
    Option.map(({ value }) => value),
  );
  return step.evolve({
    active: pipe(
      child,
      Option.getOrElse(() => row.value),
    ),
  });
};

const outward = (step: Step, row: TreeRow): Stepped => {
  if (row.open) {
    return toggling(step, row);
  }
  return step.evolve({ active: row.parent ?? row.value });
};

/** @hime5 dorvelin.tree.move */
interface Move {
  readonly key: string;
  readonly extend: boolean;
  readonly rtl: boolean;
}

const sideways = (step: Step, row: TreeRow, { key, rtl }: Move): Stepped => {
  if ((key === KEY.ArrowRight) === rtl) {
    return outward(step, row);
  }
  return inward(step, row);
};

const moving = (step: Step, move: Move): Stepped =>
  pipe(
    activeRow(step.props, step.model.active),
    Option.match({
      onNone: () => step.evolve({}),
      onSome: (row) => {
        const { key, extend } = move;
        if (key === KEY.ArrowRight || key === KEY.ArrowLeft) {
          return sideways(step, row, move);
        }
        const next = steppedTo(shownRows(step.props), { from: row.value, key });
        const value = pipe(
          next,
          Option.getOrElse(() => row.value),
        );
        if (extend && step.props.multiple === true) {
          return picking(step, {
            value,
            extend,
            add: false,
            anchor: step.model.anchor ?? row.value,
          });
        }
        return step.evolve({ active: value, anchor: value });
      },
    }),
  );

const siblings = (step: Step): Stepped => {
  const rows = shownRows(step.props);
  const parent = pipe(
    activeRow(step.props, step.model.active),
    Option.map((row) => row.parent),
    Option.getOrNull,
  );
  return step.emit(
    ...pipe(
      rows,
      Arr.filter((row) => row.branch && !row.open && row.parent === parent),
      Arr.flatMap(({ value }) => toggledEvents(step.props, value, true)),
    ),
  );
};

const enabledValues = (rows: readonly TreeRow[]): readonly string[] =>
  pipe(
    rows,
    Arr.filter(({ disabled }) => !disabled),
    Arr.map(({ value }) => value),
  );

/** @internal */
export const keyed = (step: Step, press: typeof KeyPress.Type, rtl: boolean): Stepped =>
  KeyPress.match(press, {
    All: () => {
      const value = enabledValues(shownRows(step.props));
      return step.emit(TreeEvents.Picked({ value }));
    },
    Pick: ({ extend }) => chosen(step, extend),
    Move: ({ key, extend }) => moving(step, { key, extend, rtl }),
    Write: ({ key }) => {
      if (key === "*") {
        return siblings(step);
      }
      return step
        .evolve(typedTo(shownRows(step.props), step.model, key))
        .run(Typeahead.waitReset(() => TreeMessage.Rested()));
    },
  });

/** @internal */
export const switching = (step: Step, value: string): Stepped =>
  pipe(
    shownRows(step.props),
    Arr.findFirst((row) => row.value === value),
    Option.match({ onNone: () => step.evolve({}), onSome: (row) => toggling(step, row) }),
  );
