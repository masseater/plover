import { Effect } from "effect";

/** @internal */
export const whenLoaded = (run: Effect.Effect<void>, signal: AbortSignal): Effect.Effect<void> =>
  Effect.suspend(() => {
    if (document.readyState === "complete") {
      return run;
    }
    return Effect.sync(() => {
      globalThis.addEventListener(
        "load",
        () => {
          Effect.runFork(run);
        },
        { once: true, signal },
      );
    });
  });
