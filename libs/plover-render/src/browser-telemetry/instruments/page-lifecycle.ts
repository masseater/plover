import { Effect, MutableRef } from "effect";

import type { Instrument, Instrumented } from "./instrument.ts";

/** @hime5 plover.page-lifecycle.no-amount */
const NO_AMOUNT = 0;

/** @hime5 plover.page-lifecycle.visible-time */
interface VisibleTime {
  readonly hidden: (now: number) => void;
  readonly shown: (now: number) => void;
  readonly total: (now: number) => number;
}

const visibleTime = ({ document, performance }: Window): VisibleTime => {
  const since = MutableRef.make(performance.now());
  const before = MutableRef.make(NO_AMOUNT);
  return {
    hidden: (now): void => {
      MutableRef.update(before, (total) => total + now - MutableRef.get(since));
    },
    shown: (now): void => {
      MutableRef.set(since, now);
    },
    total: (now): number => {
      if (document.visibilityState === "visible") {
        return MutableRef.get(before) + now - MutableRef.get(since);
      }
      return MutableRef.get(before);
    },
  };
};

const visibilityChanged =
  ({ emit, view }: Instrumented, visible: VisibleTime) =>
  (): void => {
    const now = view.performance.now();
    if (view.document.visibilityState === "hidden") {
      visible.hidden(now);
    } else {
      visible.shown(now);
    }
    emit({
      eventName: "browser.page.visibility",
      attributes: {
        "browser.page.visibility_state": view.document.visibilityState,
        "browser.page.elapsed": now,
      },
    });
  };

const pageShown =
  ({ emit, view }: Instrumented, visible: VisibleTime) =>
  ({ persisted }: PageTransitionEvent): void => {
    if (persisted) {
      const now = view.performance.now();
      visible.shown(now);
      emit({ eventName: "browser.page.restored", attributes: { "browser.page.elapsed": now } });
    }
  };

const pageHidden =
  ({ emit, view }: Instrumented, visible: VisibleTime) =>
  ({ persisted }: PageTransitionEvent): void => {
    const now = view.performance.now();
    emit({
      eventName: "browser.page.hide",
      attributes: {
        "browser.page.persisted": persisted,
        "browser.page.elapsed": now,
        "browser.page.visible_duration": visible.total(now),
      },
    });
  };

/** @internal */
export const pageLifecycle: Instrument = (page) =>
  Effect.sync(() => {
    const { signal } = page;
    const visible = visibleTime(page.view);
    document.addEventListener("visibilitychange", visibilityChanged(page, visible), { signal });
    globalThis.addEventListener("pageshow", pageShown(page, visible), { signal });
    globalThis.addEventListener("pagehide", pageHidden(page, visible), { signal });
  });
