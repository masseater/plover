import { logs } from "@opentelemetry/api";
import type { Attributes, LoggerProvider } from "@opentelemetry/api";
import type { Instrumentation, InstrumentationDeps } from "@opentelemetry/browser-sdk";
import { Option, pipe } from "effect";

/** @hime5 plover.page-lifecycle.scope */
const SCOPE = "plover/page-lifecycle";

/** @hime5 plover.page-lifecycle.emit */
type Emit = (eventName: string, attributes: Attributes) => void;

const emitterOf =
  (deps: InstrumentationDeps): Emit =>
  (eventName, attributes): void => {
    pipe(
      Option.fromNullishOr(deps.loggerProvider),
      Option.getOrElse((): LoggerProvider => logs.getLoggerProvider()),
    )
      .getLogger(SCOPE)
      .emit({ eventName, attributes });
  };

const listen = (emit: Emit, signal: AbortSignal): void => {
  let visibleSince = performance.now();
  let visibleTotal = 0;
  document.addEventListener(
    "visibilitychange",
    () => {
      const now = performance.now();
      if (document.visibilityState === "hidden") {
        visibleTotal += now - visibleSince;
      } else {
        visibleSince = now;
      }
      emit("browser.page.visibility", {
        "browser.page.visibility_state": document.visibilityState,
        "browser.page.elapsed": now,
      });
    },
    { signal },
  );
  globalThis.addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted) {
        visibleSince = performance.now();
        emit("browser.page.restored", { "browser.page.elapsed": visibleSince });
      }
    },
    { signal },
  );
  globalThis.addEventListener(
    "pagehide",
    (event) => {
      const now = performance.now();
      let visible = visibleTotal;
      if (document.visibilityState === "visible") {
        visible += now - visibleSince;
      }
      emit("browser.page.hide", {
        "browser.page.persisted": event.persisted,
        "browser.page.elapsed": now,
        "browser.page.visible_duration": visible,
      });
    },
    { signal },
  );
};

/** @internal */
export const pageLifecycle = (): Instrumentation => {
  const state = { controller: new AbortController(), enabled: false };
  return {
    instrumentationName: SCOPE,
    enable: (deps = {}): void => {
      if (!state.enabled) {
        state.controller = new AbortController();
        listen(emitterOf(deps), state.controller.signal);
        state.enabled = true;
      }
    },
    disable: (): void => {
      state.controller.abort();
      state.enabled = false;
    },
    isEnabled: (): boolean => state.enabled,
  };
};
