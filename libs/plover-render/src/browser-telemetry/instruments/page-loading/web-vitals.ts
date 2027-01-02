import { Effect, Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";
import { onCLS, onFCP, onINP, onLCP, onTTFB } from "web-vitals/attribution";
import type { INPAttribution, MetricWithAttribution } from "web-vitals/attribution";

import type { Instrument } from "#/browser-telemetry/instruments/instrument.ts";
import {
  sanitizedScript,
  scriptsOf,
} from "#/browser-telemetry/instruments/long-animation-frame.ts";
import { fieldsOf } from "#/browser-telemetry/instruments/performance-entries.ts";
import { jsonText } from "#/browser-telemetry/json-text.ts";

/** @hime5 plover.web-vitals.soft-navigations */
const SOFT_NAVIGATIONS = { reportSoftNavs: true };

/** @hime5 plover.web-vitals.no-amount */
const NO_AMOUNT = 0;

/** @hime5 plover.web-vitals.origin */
const ORIGIN = 0;

const interactionText = (attribution: INPAttribution): string => {
  const { longestScript, longAnimationFrameEntries } = attribution;
  return jsonText({
    ...attribution,
    longAnimationFrameEntries: pipe(
      longAnimationFrameEntries,
      Arr.map((frame) =>
        Rec.set(fieldsOf(frame), "scripts", pipe(scriptsOf(frame), Arr.map(sanitizedScript))),
      ),
    ),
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

const timeOf = (metric: MetricWithAttribution): Option.Option<number> => {
  if (metric.name === "CLS") {
    return Option.fromUndefinedOr(metric.attribution.largestShiftTime);
  }
  if (metric.name === "INP") {
    return Option.fromUndefinedOr(metric.attribution.interactionTime);
  }
  return Option.some((metric.navigationStartTime ?? NO_AMOUNT) + metric.value);
};

/** @internal */
export const webVitals: Instrument = ({ emit, signal }) => {
  const reported = (metric: MetricWithAttribution): void => {
    if (signal.aborted) {
      return;
    }
    emit({
      eventName: "browser.web_vital",
      at: Option.getOrUndefined(timeOf(metric)),
      body: bodyOf(metric),
      attributes: {
        "browser.web_vital.name": Str.toLowerCase(metric.name),
        "browser.web_vital.value": metric.value,
        "browser.web_vital.delta": metric.delta,
        "browser.web_vital.rating": metric.rating,
        "browser.web_vital.id": metric.id,
        "browser.web_vital.navigation_type": metric.navigationType,
        "browser.web_vital.navigation_id": Option.getOrUndefined(
          Option.liftPredicate(metric.navigationId, (id) => id > ORIGIN),
        ),
        "browser.web_vital.navigation_url": metric.navigationURL,
      },
    });
  };
  return Effect.sync(() => {
    onCLS(reported, SOFT_NAVIGATIONS);
    onINP(reported, SOFT_NAVIGATIONS);
    onLCP(reported, SOFT_NAVIGATIONS);
    onFCP(reported, SOFT_NAVIGATIONS);
    onTTFB(reported);
  });
};
