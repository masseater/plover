/** @hime5 dorvelin.behaviors.swallow */
interface Swallow {
  readonly signal: AbortSignal;
  readonly drops: (event: Event) => boolean;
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
      if (event.composedPath().includes(node) && drops(event)) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    { signal, capture: true },
  );
};
