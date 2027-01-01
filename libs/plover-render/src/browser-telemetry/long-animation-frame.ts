import { Array as Arr, Option, Predicate, Record as Rec, pipe } from "effect";

import type { Instrument } from "./instrument.ts";
import type { Attributes } from "./log-record.ts";
import { fieldsOf, named, observed } from "./performance-entries.ts";
import { sanitizedInvoker, sanitizedUrl } from "./sanitized-url.ts";

/** @hime5 plover.long-animation-frame.prefix */
const PREFIX = "browser.long_animation_frame.";

/** @hime5 plover.long-animation-frame.script-fields */
const SCRIPT_FIELDS = [
  "startTime",
  "duration",
  "executionStart",
  "invokerType",
  "sourceFunctionName",
  "sourceCharPosition",
  "pauseDuration",
  "forcedStyleAndLayoutDuration",
  "windowAttribution",
];

/** @hime5 plover.long-animation-frame.not-reached */
const NOT_REACHED = 0;

/** @hime5 plover.long-animation-frame.script */
type Script = Readonly<{ toJSON: () => unknown }>;

const isScript = (value: unknown): value is Script =>
  Predicate.hasProperty(value, "toJSON") && Predicate.isFunction(value.toJSON);

const sanitized = (value: unknown, sanitize: (text: string) => string): unknown => {
  if (Predicate.isString(value)) {
    return sanitize(value);
  }
  return value;
};

/** @internal */
export const sanitizedScript = (script: Script): Attributes => {
  const fields = fieldsOf(script);
  return {
    ...fields,
    invoker: sanitized(fields["invoker"], (text) => sanitizedInvoker(text, fields["invokerType"])),
    sourceURL: sanitized(fields["sourceURL"], sanitizedUrl),
  };
};

/** @internal */
export const scriptsOf = (frame: PerformanceEntry): readonly Script[] => {
  if (!Predicate.hasProperty(frame, "scripts") || !Arr.isArray(frame.scripts)) {
    return [];
  }
  return pipe(frame.scripts, Arr.filter(isScript));
};

const scriptAttributes = (script: Script): Attributes => {
  const fields = sanitizedScript(script);
  return {
    ...named("", fields, SCRIPT_FIELDS),
    invoker: fields["invoker"],
    source_url: fields["sourceURL"],
  };
};

const isReached = (value: unknown): boolean => Predicate.isNumber(value) && value > NOT_REACHED;

const frameAttributes = (frame: PerformanceEntry): Attributes => {
  const fields = fieldsOf(frame);
  const scripts = pipe(scriptsOf(frame), Arr.map(scriptAttributes));
  return {
    ...named(PREFIX, fields, ["startTime", "duration", "blockingDuration"]),
    ...pipe(
      {
        [`${PREFIX}render_start`]: fields["renderStart"],
        [`${PREFIX}style_and_layout_start`]: fields["styleAndLayoutStart"],
        [`${PREFIX}first_ui_event_timestamp`]: fields["firstUIEventTimestamp"],
      },
      Rec.filter(isReached),
    ),
    [`${PREFIX}scripts`]: Option.getOrUndefined(
      Option.liftPredicate(scripts, Arr.isReadonlyArrayNonEmpty),
    ),
  };
};

/** @internal */
export const longAnimationFrame: Instrument = ({ emit, signal }) => {
  observed("long-animation-frame", signal, (frame) => {
    emit({
      eventName: "browser.long_animation_frame",
      at: frame.startTime,
      attributes: frameAttributes(frame),
    });
  });
};
