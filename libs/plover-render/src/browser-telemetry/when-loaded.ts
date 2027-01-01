/** @internal */
export const whenLoaded = (run: () => void, signal: AbortSignal): void => {
  if (document.readyState === "complete") {
    run();
  } else {
    globalThis.addEventListener("load", run, { once: true, signal });
  }
};
