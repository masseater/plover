import { Option, Predicate, pipe } from "effect";

import type { Instrument } from "#/browser-telemetry/instruments/instrument.ts";
import { fieldsOf, named, observed } from "#/browser-telemetry/instruments/performance-entries.ts";
import type { Attributes } from "#/browser-telemetry/log-record.ts";

/** @hime5 plover.element-timing.prefix */
const PREFIX = "browser.element_timing.";

const imageAttributes = (fields: Attributes): Attributes => {
  if (fields["name"] !== "image-paint") {
    return {};
  }
  return {
    ...named(PREFIX, fields, ["loadTime", "naturalWidth", "naturalHeight"]),
    "url.full": fields["url"],
  };
};

const elementName = (entry: PerformanceEntry): Option.Option<string> => {
  if (!Predicate.hasProperty(entry, "element")) {
    return Option.none();
  }
  return pipe(
    Option.some(entry.element),
    Option.filter((element) => element instanceof Element),
    Option.map(({ localName }) => localName),
  );
};

/** @internal */
export const elementTiming: Instrument = ({ emit, signal }) =>
  observed("element", signal, (entry) => {
    const fields = fieldsOf(entry);
    emit({
      eventName: "browser.element_timing",
      at: entry.startTime,
      attributes: {
        ...named(PREFIX, fields, ["identifier", "renderTime", "startTime"]),
        [`${PREFIX}element`]: Option.getOrUndefined(elementName(entry)),
        ...imageAttributes(fields),
      },
    });
  });
