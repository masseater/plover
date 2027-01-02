import { Effect, Array as Arr, pipe } from "effect";

import { SEVERITY } from "#/browser-telemetry/log-record.ts";

import type { Instrument } from "./instrument.ts";
import { loggedText } from "./shown-text.ts";

/** @hime5 plover.console.methods */
const METHODS = [
  { method: "debug", severity: SEVERITY.debug },
  { method: "log", severity: SEVERITY.info },
  { method: "info", severity: SEVERITY.info },
  { method: "warn", severity: SEVERITY.warn },
  { method: "error", severity: SEVERITY.error },
] as const;

/** @internal */
export const consoleCalls: Instrument = ({ emit, activeSpan, signal }) =>
  Effect.sync(() => {
    const target = globalThis.console;
    const state = { recording: false };
    for (const { method, severity } of METHODS) {
      const original: (...values: readonly unknown[]) => void = target[method].bind(target);
      const recorded = (values: readonly unknown[]): void => {
        state.recording = true;
        try {
          emit({
            eventName: "browser.console",
            severity,
            severityText: method,
            body: pipe(values, Arr.map(loggedText), Arr.join(" ")),
            span: activeSpan(),
            attributes: { "browser.console.method": method },
          });
        } finally {
          state.recording = false;
        }
      };
      target[method] = (...values: readonly unknown[]): void => {
        if (!state.recording && !signal.aborted) {
          recorded(values);
        }
        original(...values);
      };
    }
  });
