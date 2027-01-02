import { Effect } from "effect";
/** @hime5 dorvelin.own-gestures.browser-gestures */
const BROWSER_GESTURES = "none";

/** @internal */
export const ownGestures = (node: HTMLElement): Effect.Effect<void> =>
  Effect.sync(() => {
    node.style.touchAction = BROWSER_GESTURES;
  });
