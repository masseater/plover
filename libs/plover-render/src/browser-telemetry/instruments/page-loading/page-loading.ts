import type { Instrument } from "#/browser-telemetry/instruments/instrument.ts";

import { elementTiming } from "./element-timing.ts";
import { navigation } from "./navigation.ts";
import { pageLoad } from "./page-load.ts";
import { resourceTiming } from "./resource-timing.ts";
import { webVitals } from "./web-vitals.ts";

/**
 * @hime5 plover.page-loading.instruments
 * @internal
 */
export const PAGE_LOADING: readonly Instrument[] = [
  pageLoad,
  navigation,
  resourceTiming,
  elementTiming,
  webVitals,
];
