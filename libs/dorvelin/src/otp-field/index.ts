import { Array as Arr, Predicate, Redacted, Result, Schema, String as Str, pipe } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  OTPField as KitOTPField,
  OTPFieldEvents as KitOTPFieldEvents,
  OTPFieldProps as KitOTPFieldProps,
} from "effect/ui/kit";

import { locksOf } from "#/describe-choices/index.ts";
import { describePart, sets } from "#/describe-part/index.ts";
import { stateless } from "#/flag.ts";

/**
 * @hime5 dorvelin.otp-field.props
 * @stability experimental
 */
export const OTPFieldProps = Schema.Struct({
  ...KitOTPFieldProps.fields,
  pattern: Schema.optional(Schema.String),
});

type Props = typeof OTPFieldProps.Type;

/** @hime5 dorvelin.otp-field.event */
type Event = KitOTPFieldEvents;

/** @hime5 dorvelin.otp-field.message */
const OTPFieldMessage = UiSchema.TaggedEnum({ Asked: { event: KitOTPFieldEvents } });

/** @stability experimental */
export const fittingCode = (text: string, pattern: string | undefined): string => {
  if (Predicate.isUndefined(pattern)) {
    return text;
  }
  const wanted = new RegExp(`^${pattern}$`, "u");
  return pipe(
    Str.split(text, ""),
    Arr.filter((character) => wanted.test(character)),
    Arr.join(""),
  );
};

const reasonOf = (event: Event): Extract<Event["reason"], "input-change" | "input-paste"> => {
  if (event.reason === "input-paste") {
    return "input-paste";
  }
  return "input-change";
};

const eventsFor = (event: Event, { pattern }: Props): readonly Event[] => {
  const text = Redacted.value(event.value);
  const fitting = fittingCode(text, pattern);
  if (fitting === text) {
    return [event];
  }
  if (!KitOTPFieldEvents.guards.Updated(event)) {
    return [];
  }
  return [
    KitOTPFieldEvents.Updated({ value: Redacted.make(fitting), reason: event.reason }),
    KitOTPFieldEvents.Rejected({ value: event.value, reason: reasonOf(event) }),
  ];
};

const validationOf = ({ pattern, validationType }: Props): Props["validationType"] => {
  if (Predicate.isUndefined(pattern)) {
    return validationType;
  }
  return "none";
};

/** @hime5 dorvelin.otp-field.headless */
const Headless = Html.component({
  name: "DorvelinOTPField",
  props: OTPFieldProps,
  model: Schema.Null,
  message: OTPFieldMessage,
  events: KitOTPFieldEvents,
  restore: false,
}).make({
  init: stateless,
  update: { Asked: (step, { event }) => step.emit(...eventsFor(event, step.props)) },
  parts: (part) => {
    const { pattern: _pattern, ...props } = part.props;
    return part.child(KitOTPField, {
      props: { ...props, validationType: validationOf(part.props) },
      onEmit: (event) => OTPFieldMessage.Asked({ event }),
      parts: (field) => ({ ...field }),
    });
  },
});

/** @stability experimental */
export const OTPField = describePart(Headless, {
  kind: "otp-field",
  anchors: ["root"],
  face: (props) => ({ ...locksOf(props), value: props.value, secret: true, max: props.length }),
  actions: {
    set: sets("Enter the code.", Schema.String, ({ length, pattern }, code) => {
      if (fittingCode(code, pattern) !== code || Str.length(code) > length) {
        return Result.fail("the code does not fit the field");
      }
      return KitOTPFieldEvents.Updated({ value: Redacted.make(code), reason: "input-change" });
    }),
  },
});
