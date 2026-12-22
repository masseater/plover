import {
  Array as Arr,
  DateTime,
  Option,
  Record as Rec,
  Result,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { Command, Mount, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";

import { AnyDay } from "#/calendar/index.ts";
import { locksOf } from "#/describe-choices/index.ts";
import { describePart, sets } from "#/describe-part/index.ts";
import { flag, only, said, stateless } from "#/flag.ts";
import { ONE } from "#/numbers.ts";

import {
  ClockFields,
  Draft,
  Unit,
  dateOf,
  digitText,
  digitsOf,
  draftOf,
  isAfternoon,
  isTwelveHour,
  isWhole,
  reachOf,
  segmentsOf,
  stepped,
  typedDigits,
  withDigits,
  withPeriod,
} from "./segments.ts";
import { TrackSegments } from "./track-segments.ts";

export { Granularity } from "./segments.ts";
export type { DateTimeSegment } from "./segments.ts";

/**
 * @hime5 dorvelin.date-time-field.props
 * @stability experimental
 */
export const DateTimeFieldProps = Schema.Struct({
  ...ClockFields,
  value: Schema.NullOr(AnyDay),
  min: Schema.optional(AnyDay),
  max: Schema.optional(AnyDay),
  label: Schema.optional(Schema.String),
  disabled: Schema.optional(Schema.Boolean),
  readOnly: Schema.optional(Schema.Boolean),
  required: Schema.optional(Schema.Boolean),
  name: Schema.optional(Schema.String),
  form: Schema.optional(Schema.String),
});

type Props = typeof DateTimeFieldProps.Type;

/**
 * @hime5 dorvelin.date-time-field.events
 * @stability experimental
 */
export const DateTimeFieldEvents = UiSchema.TaggedEnum({
  Committed: { value: Schema.NullOr(Schema.DateTimeUtc) },
});

/** @hime5 dorvelin.date-time-field.message */
const FieldMessage = UiSchema.TaggedEnum({
  Typed: { unit: Unit, text: Schema.String },
  Stepped: { unit: Unit, by: Schema.Finite },
  Emptied: { unit: Unit },
  TurnedPeriod: { afternoon: Schema.Boolean },
  Left: {},
});

type Message = typeof FieldMessage.Type;

type Event = typeof DateTimeFieldEvents.Type;

/** @hime5 dorvelin.date-time-field.segment-ref */
const SegmentRef = Html.ref("DorvelinDateTimeSegment", "input");

const isInRange = ({ min, max }: Props, date: DateTime.Utc): boolean =>
  DateTime.between(date, { minimum: min ?? date, maximum: max ?? date });

const keyMessage = (unit: typeof Unit.Type, page: number, key: string): Message | undefined => {
  const steps: Readonly<Record<string, number>> = {
    ArrowUp: 1,
    ArrowDown: -1,
    PageUp: page,
    PageDown: -page,
  };
  if (key === "Backspace" || key === "Delete") {
    return FieldMessage.Emptied({ unit });
  }
  if (key === "Enter") {
    return FieldMessage.Left();
  }
  return pipe(
    Rec.get(steps, key),
    Option.map((by) => FieldMessage.Stepped({ unit, by })),
    Option.getOrUndefined,
  );
};

const isLocked = ({ disabled = false, readOnly = false }: Props): boolean => disabled || readOnly;

const focusNext = (props: Props, unit: typeof Unit.Type): Option.Option<typeof Unit.Type> => {
  const units = pipe(
    segmentsOf(props),
    Arr.flatMap((segment) => {
      if (segment.kind === "unit") {
        return [segment.unit];
      }
      return [];
    }),
  );
  return Arr.get(units, units.indexOf(unit) + ONE);
};

/** @hime5 dorvelin.date-time-field.model */
const FieldModel = Schema.Struct({ draft: Schema.NullOr(Draft), invalid: Schema.Boolean });

const drafted = (props: Props, model: typeof FieldModel.Type): typeof Draft.Type =>
  model.draft ?? draftOf(props.value, props);

const committed = (
  props: Props,
  draft: typeof Draft.Type,
): Result.Result<DateTime.Utc | null, string> => {
  if (Rec.isEmptyRecord(draft)) {
    return Result.succeed(stateless());
  }
  return pipe(
    Option.liftPredicate(draft, (held) => isWhole(held, props)),
    Option.flatMap((held) => dateOf(held, props)),
    Result.fromOption(() => "the date is not complete"),
    Result.filterOrFail(
      (date) => isInRange(props, date),
      () => "the date is out of the range that can be set",
    ),
  );
};

const isoText = (date: DateTime.DateTime | null): string | null =>
  pipe(Option.fromNullOr(date), Option.map(DateTime.formatIso), Option.getOrNull);

const periodOf = (draft: typeof Draft.Type): "am" | "pm" =>
  pipe(
    isAfternoon(draft),
    Option.filter(Boolean),
    Option.map(() => "pm" as const),
    Option.getOrElse(() => "am" as const),
  );

const segmentLabel = (
  { label = "", locale }: Props,
  unit: typeof Unit.Type | "dayPeriod",
): string => {
  const names = new Intl.DisplayNames(locale, { type: "dateTimeField" });
  return pipe([label, names.of(unit) ?? unit], Arr.join(" "), Str.trim);
};

/** @hime5 dorvelin.date-time-field.segment-attribute */
type SegmentAttribute =
  | "data-segment"
  | "aria-label"
  | "aria-valuemin"
  | "aria-valuemax"
  | "aria-valuenow";

/** @hime5 dorvelin.date-time-field.spin */
const SPIN = {
  type: "text",
  role: "spinbutton",
  inputmode: "numeric",
  autocomplete: "off",
} as const;

const segmentAttrs = (
  props: Props,
  draft: typeof Draft.Type,
  unit: typeof Unit.Type,
): Readonly<Record<SegmentAttribute, string | undefined>> => {
  const twelve = isTwelveHour(props);
  const reach = reachOf(unit, twelve);
  return {
    "data-segment": unit,
    "aria-label": segmentLabel(props, unit),
    "aria-valuemin": String(reach.minimum),
    "aria-valuemax": String(reach.maximum),
    "aria-valuenow": pipe(digitsOf(draft, unit, twelve), Option.map(String), Option.getOrUndefined),
  };
};

/** @hime5 dorvelin.date-time-field.headless */
const Headless = Html.component({
  name: "DateTimeField",
  props: DateTimeFieldProps,
  model: FieldModel,
  message: FieldMessage,
  events: DateTimeFieldEvents,
  restore: false,
}).make({
  init: () => ({ draft: stateless(), invalid: false }),
  update: {
    Typed: (step, { unit, text }) => {
      const twelve = isTwelveHour(step.props);
      const draft = drafted(step.props, step.model);
      return pipe(
        typedDigits(reachOf(unit, twelve), text),
        Option.match({
          onNone: () => step.evolve({ draft: Rec.remove(draft, unit) }),
          onSome: ({ digits, isDone }) => {
            const next = step.evolve({ draft: withDigits(draft, { unit, twelve }, digits) });
            const following = focusNext(step.props, unit);
            if (!isDone || Option.isNone(following)) {
              return next;
            }
            const focused = HtmlCommand.Focus.make({ ref: SegmentRef.at(following.value) });
            return next.run(pipe(focused, Command.asNoop));
          },
        }),
      );
    },
    Stepped: (step, { unit, by }) => {
      const twelve = isTwelveHour(step.props);
      const draft = drafted(step.props, step.model);
      const digits = stepped(reachOf(unit, twelve), digitsOf(draft, unit, twelve), by);
      return step.evolve({ draft: withDigits(draft, { unit, twelve }, digits) });
    },
    Emptied: (step, { unit }) =>
      step.evolve({ draft: Rec.remove(drafted(step.props, step.model), unit) }),
    TurnedPeriod: (step, { afternoon }) =>
      step.evolve({ draft: withPeriod(drafted(step.props, step.model), afternoon) }),
    Left: (step) =>
      pipe(
        Option.fromNullOr(step.model.draft),
        Option.match({
          onNone: () => step.model,
          onSome: (draft) =>
            Result.match(committed(step.props, draft), {
              onFailure: () => step.evolve({ invalid: true }),
              onSuccess: (value) =>
                step
                  .evolve({ draft: stateless(), invalid: false })
                  .emit(DateTimeFieldEvents.Committed({ value })),
            }),
        }),
      ),
  },
  parts: (part, model) => {
    const { props } = part;
    const { disabled = false, name, form } = props;
    const draft = drafted(props, model);
    const twelve = isTwelveHour(props);
    const leaving = pipe(
      TrackSegments({}),
      Mount.map(() => FieldMessage.Left()),
    );
    const segment = part.part("input", (element, unit: typeof Unit.Type) => {
      const reach = reachOf(unit, twelve);
      const held = digitsOf(draft, unit, twelve);
      return element
        .attrs(segmentAttrs(props, draft, unit))
        .attrs({
          ...SPIN,
          readonly: flag(props.readOnly),
          "aria-required": said(props.required),
          "aria-invalid": said(model.invalid),
        })
        .disabled(disabled)
        .value(digitText(held, reach))
        .ref(SegmentRef.at(unit))
        .on("input", ({ value }) => FieldMessage.Typed({ unit, text: value }))
        .on("keydown", ({ key }) => only(!isLocked(props), keyMessage(unit, reach.page, key)), {
          preventDefault: true,
        });
    });
    return {
      invalid: model.invalid,
      segments: segmentsOf(props),
      segment,
      root: part.part("div", (element) =>
        element
          .attrs({ role: "group", "data-disabled": flag(disabled) })
          .attr("data-invalid", flag(model.invalid))
          .onMount(leaving),
      ),
      period: part.part("select", (element) =>
        element
          .attrs({ "aria-label": segmentLabel(props, "dayPeriod"), "data-segment": "period" })
          .disabled(isLocked(props))
          .value(periodOf(draft))
          .on("change", ({ value }) => FieldMessage.TurnedPeriod({ afternoon: value === "pm" })),
      ),
      field: part.part("input", (element) =>
        element.attrs({ type: "hidden", name, form, value: isoText(props.value) ?? "" }),
      ),
    };
  },
});

/** @stability experimental */
export const DateTimeField = describePart(Headless, {
  kind: "date-time-field",
  anchors: ["root"],
  face: (props) => ({
    ...locksOf(props),
    value: isoText(props.value),
  }),
  actions: {
    set: sets(
      "Set the date and time, such as 2026-01-31T09:30:00Z, or null to empty it.",
      Schema.NullOr(Schema.String),
      (props: Props, wanted): Result.Result<Event, string> =>
        pipe(
          Option.fromNullOr(wanted),
          Option.match({
            onNone: (): Result.Result<DateTime.Utc | null, string> => Result.succeed(stateless()),
            onSome: (text): Result.Result<DateTime.Utc | null, string> =>
              pipe(
                DateTime.make(text),
                Option.map(DateTime.toUtc),
                Result.fromOption(() => `${text} is not a date`),
                Result.flatMap((date) => committed(props, draftOf(date, props))),
              ),
          }),
          Result.map((value) => DateTimeFieldEvents.Committed({ value })),
        ),
    ),
  },
});
