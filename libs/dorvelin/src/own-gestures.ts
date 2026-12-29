/** @hime5 dorvelin.own-gestures.browser-gestures */
const BROWSER_GESTURES = "none";

/** @internal */
export const ownGestures = (node: HTMLElement): void => {
  node.style.touchAction = BROWSER_GESTURES;
};
