import {
  Function,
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

import { FormFields, locksOf, isLocked } from "#/describe-choices/index.ts";
import { describePart, sets } from "#/describe-part/index.ts";
import { flags, spoken } from "#/flag.ts";
import { PLACE_STEP } from "#/numbers.ts";

import type { Unit } from "./segments.ts";
import {
  ClockFields,
  Draft,
  dateOf,
  digitHint,
  digitText,
  digitsOf,
  draftOf,
  isAfternoon,
  isEmptied,
  isTwelveHour,
  isWhole,
  reachOf,
  segmentsOf,
  stepped,
  typedDigits,
  withDigits,
  withPeriod,
  zoneOf,
} from "./segments.ts";
import { FieldMessage, TrackSegments, keyMessage } from "./track-segments.ts";

/**
 * @hime5 dorvelin.date-time-field.props
 * @stability experimental
 */
export const DateTimeFieldProps = Schema.Struct({
  ...ClockFields,
  value: Schema.NullOr(Schema.DateTimeUtc),
  min: Schema.optional(Schema.DateTimeUtc),
  max: Schema.optional(Schema.DateTimeUtc),
  label: Schema.optional(Schema.String),
  ...FormFields,
});

type Props = typeof DateTimeFieldProps.Type;

/**
 * @hime5 dorvelin.date-time-field.events
 * @stability experimental
 */
export const DateTimeFieldEvents = UiSchema.TaggedEnum({
  Committed: { value: Schema.NullOr(Schema.DateTimeUtc) },
});

/** @stability experimental */
export const dateTimeFieldEvents = (): typeof DateTimeFieldEvents => DateTimeFieldEvents;

type Event = typeof DateTimeFieldEvents.Type;

/** @hime5 dorvelin.date-time-field.segment-ref */
const SegmentRef = Html.ref("DorvelinDateTimeSegment", "input");

const isInRange = ({ min, max }: Props, date: DateTime.Utc): boolean =>
  DateTime.between(date, { minimum: min ?? date, maximum: max ?? date });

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
  return Arr.get(units, units.indexOf(unit) + PLACE_STEP);
};

/** @hime5 dorvelin.date-time-field.model */
const FieldModel = Schema.Struct({ draft: Schema.NullOr(Draft), invalid: Schema.Boolean });

const drafted = (props: Props, model: typeof FieldModel.Type): typeof Draft.Type =>
  model.draft ?? draftOf(props.value, zoneOf(props.timeZone));

const committed = (
  props: Props,
  draft: typeof Draft.Type,
): Result.Result<DateTime.Utc | null, string> => {
  if (isEmptied(draft, props)) {
    return Result.succeed(Function.constNull());
  }
  return pipe(
    Option.liftPredicate(draft, (held) => isWhole(held, props)),
    Option.flatMap((held) => dateOf(held, zoneOf(props.timeZone))),
    Result.fromOption(() => "the date is not complete"),
    Result.filterOrFail(
      (date) => isInRange(props, date),
      () => "the date is out of the range that can be set",
    ),
  );
};

const isoText = (date: DateTime.DateTime | null): Option.Option<string> =>
  pipe(Option.fromNullOr(date), Option.map(DateTime.formatIso));

const isSameInstant = (one: DateTime.DateTime | null, other: DateTime.DateTime | null): boolean =>
  Option.getOrNull(isoText(one)) === Option.getOrNull(isoText(other));

const periodOf = (draft: typeof Draft.Type): "am" | "pm" =>
  pipe(
    isAfternoon(draft),
    Option.filter(Boolean),
    Option.map(() => "pm" as const),
    Option.getOrElse(() => "am" as const),
  );

const segmentLabel = (
  { label = "", locale }: Props,
  unit: Intl.DateTimeFormatPartTypes,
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
  | "aria-valuenow"
  | "placeholder"
  | "type"
  | "inputmode"
  | "autocomplete";

const pressing =
  (props: Props, unit: typeof Unit.Type) =>
  ({ key }: Html.KeyPayload): typeof FieldMessage.Type | undefined => {
    const { page } = reachOf(unit, isTwelveHour(props));
    return pipe(
      keyMessage(unit, page, key),
      Option.filter(() => !isLocked(props)),
      Option.getOrUndefined,
    );
  };

const stateMarks = (
  { readOnly, required }: Props,
  invalid: boolean,
): Readonly<{
  role: "spinbutton";
  readonly: "" | undefined;
  "aria-required": "true" | undefined;
  "aria-invalid": "true" | undefined;
}> => ({
  role: "spinbutton",
  ...flags({ readonly: readOnly }),
  ...spoken({ "aria-required": required, "aria-invalid": invalid }),
});

const segmentAttrs = (
  props: Props,
  draft: typeof Draft.Type,
  unit: typeof Unit.Type,
): Readonly<Record<SegmentAttribute, string | undefined>> => {
  const twelve = isTwelveHour(props);
  const reach = reachOf(unit, twelve);
  return {
    type: "text",
    inputmode: "numeric",
    autocomplete: "off",
    "data-segment": unit,
    placeholder: digitHint(reach),
    "aria-label": segmentLabel(props, unit),
    "aria-valuemin": String(reach.minimum),
    "aria-valuemax": String(reach.maximum),
    "aria-valuenow": pipe(digitsOf(draft, unit, twelve), Option.map(String), Option.getOrUndefined),
  };
};

const Headless = Html.component({
  name: "DateTimeField",
  props: DateTimeFieldProps,
  model: FieldModel,
  message: FieldMessage,
  events: DateTimeFieldEvents,
  restore: false,
}).make({
  init: () => ({ draft: Function.constNull(), invalid: false }),
  onPropsChange: ({ value }, previous) =>
    pipe(
      Option.liftPredicate(FieldMessage.Renewed(), () => !isSameInstant(value, previous.value)),
      Option.getOrUndefined,
    ),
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
    Renewed: (step) => step.evolve({ draft: Function.constNull(), invalid: false }),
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
                  .evolve({ draft: Function.constNull(), invalid: false })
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
        .attrs(stateMarks(props, model.invalid))
        .disabled(disabled)
        .value(digitText(held, reach))
        .ref(SegmentRef.at(unit))
        .on("input", ({ value }) => FieldMessage.Typed({ unit, text: value }))
        .on("keydown", pressing(props, unit), { preventDefault: true });
    });
    return {
      invalid: model.invalid,
      segments: segmentsOf(props),
      segment,
      root: part.part("div", (element) =>
        element
          .attrs({ role: "group", "aria-label": props.label })
          .attrs(flags({ "data-disabled": disabled, "data-invalid": model.invalid }))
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
        element.attrs({
          type: "hidden",
          name,
          form,
          value: Option.getOrElse(isoText(props.value), () => ""),
        }),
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
    value: Option.getOrNull(isoText(props.value)),
  }),
  actions: {
    set: sets(
      "Set the date and time, such as 2026-01-31T09:30:00Z, or null to empty it.",
      Schema.NullOr(Schema.String),
      (props: Props, wanted): Result.Result<Event, string> =>
        pipe(
          Option.fromNullOr(wanted),
          Option.match({
            onNone: (): Result.Result<DateTime.Utc | null, string> =>
              Result.succeed(Function.constNull()),
            onSome: (text): Result.Result<DateTime.Utc | null, string> =>
              pipe(
                DateTime.make(text),
                Option.map(DateTime.toUtc),
                Result.fromOption(() => `${text} is not a date`),
                Result.flatMap((date) => committed(props, draftOf(date, zoneOf(props.timeZone)))),
              ),
          }),
          Result.map((value) => DateTimeFieldEvents.Committed({ value })),
        ),
    ),
  },
});
