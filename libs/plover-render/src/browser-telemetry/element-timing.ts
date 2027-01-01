import { Option, Predicate, pipe } from "effect";

import type { Instrument } from "./instrument.ts";
import type { Attributes } from "./log-record.ts";
import { fieldsOf, named, observed } from "./performance-entries.ts";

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

const elementName = (entry: PerformanceEntry): string | undefined => {
  if (!Predicate.hasProperty(entry, "element")) {
    return Option.getOrUndefined(Option.none<string>());
  }
  return pipe(
    Option.some(entry.element),
    Option.filter((element) => element instanceof Element),
    Option.map(({ localName }) => localName),
    Option.getOrUndefined,
  );
};

/** @internal */
export const elementTiming: Instrument = ({ emit, signal }) => {
  observed("element", signal, (entry) => {
    const fields = fieldsOf(entry);
    emit({
      eventName: "browser.element_timing",
      at: entry.startTime,
      attributes: {
        ...named(PREFIX, fields, ["identifier", "renderTime", "startTime"]),
        [`${PREFIX}element`]: elementName(entry),
        ...imageAttributes(fields),
      },
    });
  });
};
