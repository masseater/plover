import { PAGE_LOADING } from "#/browser-telemetry/instruments/page-loading/index.ts";

import { consoleCalls } from "./console.ts";
import { errors } from "./errors.ts";
import { fetchCalls } from "./fetch-calls.ts";
import type { Instrument } from "./instrument.ts";
import { longAnimationFrame } from "./long-animation-frame.ts";
import { pageLifecycle } from "./page-lifecycle.ts";
import { userAction } from "./user-action.ts";

/**
 * @hime5 plover.instruments.instruments
 * @internal
 */
export const INSTRUMENTS: readonly Instrument[] = [
  ...PAGE_LOADING,
  userAction,
  longAnimationFrame,
  consoleCalls,
  errors,
  pageLifecycle,
  fetchCalls,
];
