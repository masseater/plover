import { Array as Arr, Option, String as Str, pipe } from "effect";
import { onCLS, onFCP, onINP, onLCP, onTTFB } from "web-vitals/attribution";
import type { INPAttribution, MetricWithAttribution } from "web-vitals/attribution";

import type { Instrument } from "./instrument.ts";
import { jsonText } from "./json-text.ts";
import type { Attributes } from "./log-record.ts";
import { sanitizedScript, scriptsOf } from "./long-animation-frame.ts";
import { fieldsOf } from "./performance-entries.ts";

/** @hime5 plover.web-vitals.soft-navigations */
const SOFT_NAVIGATIONS = { reportSoftNavs: true };

/** @hime5 plover.web-vitals.none */
const NONE = 0;

const sanitizedFrame = (frame: PerformanceEntry): Attributes => ({
  ...fieldsOf(frame),
  scripts: pipe(scriptsOf(frame), Arr.map(sanitizedScript)),
});

const interactionText = (attribution: INPAttribution): string => {
  const { longestScript, longAnimationFrameEntries } = attribution;
  return jsonText({
    ...attribution,
    longAnimationFrameEntries: pipe(longAnimationFrameEntries, Arr.map(sanitizedFrame)),
    ...(longestScript && {
      longestScript: { ...longestScript, entry: sanitizedScript(longestScript.entry) },
    }),
  });
};

const bodyOf = (metric: MetricWithAttribution): string => {
  if (metric.name === "INP") {
    return interactionText(metric.attribution);
  }
  return jsonText(metric.attribution);
};

const timeOf = (metric: MetricWithAttribution): number | undefined => {
  if (metric.name === "CLS") {
    return metric.attribution.largestShiftTime;
  }
  if (metric.name === "INP") {
    return metric.attribution.interactionTime;
  }
  return (metric.navigationStartTime ?? NONE) + metric.value;
};

/** @internal */
export const webVitals: Instrument = ({ emit, signal }) => {
  const reported = (metric: MetricWithAttribution): void => {
    if (signal.aborted) {
      return;
    }
    emit({
      eventName: "browser.web_vital",
      at: timeOf(metric),
      body: bodyOf(metric),
      attributes: {
        "browser.web_vital.name": Str.toLowerCase(metric.name),
        "browser.web_vital.value": metric.value,
        "browser.web_vital.delta": metric.delta,
        "browser.web_vital.rating": metric.rating,
        "browser.web_vital.id": metric.id,
        "browser.web_vital.navigation_type": metric.navigationType,
        "browser.web_vital.navigation_id": Option.getOrUndefined(
          Option.liftPredicate(metric.navigationId, (id) => id > NONE),
        ),
        "browser.web_vital.navigation_url": metric.navigationURL,
      },
    });
  };
  onCLS(reported, SOFT_NAVIGATIONS);
  onINP(reported, SOFT_NAVIGATIONS);
  onLCP(reported, SOFT_NAVIGATIONS);
  onFCP(reported, SOFT_NAVIGATIONS);
  onTTFB(reported);
};
