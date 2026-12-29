/** @hime5 dorvelin.behaviors.swallow */
interface Swallow {
  readonly signal: AbortSignal;
  readonly drops: () => boolean;
}

/** @internal */
export const swallow = (
  node: HTMLElement,
  name: "click" | "contextmenu",
  { signal, drops }: Swallow,
): void => {
  node.ownerDocument.addEventListener(
    name,
    (event) => {
      if (event.composedPath().includes(node) && drops()) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    { signal, capture: true },
  );
};
