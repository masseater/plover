import { Effect, MutableRef } from "effect";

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
): Effect.Effect<void> =>
  Effect.sync(() => {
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
  });

/** @hime5 dorvelin.behaviors.click-wait */
const CLICK_WAIT = 300;

/**
 * @hime5 dorvelin.behaviors.click-latch
 * @internal
 */
export interface ClickLatch {
  readonly close: () => void;
  readonly open: () => void;
  readonly isClosed: (event: Event) => boolean;
}

/** @internal */
export const clickLatch = Effect.fnUntraced(function* clickLatch(
  node: HTMLElement,
  { signal, endings }: Readonly<{ signal: AbortSignal; endings: readonly string[] }>,
): Effect.fn.Return<ClickLatch> {
  const until = MutableRef.make(Number.NEGATIVE_INFINITY);
  const open = (): void => {
    MutableRef.set(until, Number.NEGATIVE_INFINITY);
  };
  const isClosed = ({ timeStamp }: Event): boolean => timeStamp <= MutableRef.get(until);
  node.addEventListener("pointerdown", open, { signal });
  for (const name of endings) {
    node.ownerDocument.addEventListener(
      name,
      ({ timeStamp }) => {
        MutableRef.update(until, (last) => Math.min(last, timeStamp + CLICK_WAIT));
      },
      { signal },
    );
  }
  const drops = (event: Event): boolean => {
    const dropped = isClosed(event);
    if (Number.isFinite(MutableRef.get(until))) {
      open();
    }
    return dropped;
  };
  yield* swallow(node, "click", { signal, drops });
  return {
    open,
    isClosed,
    close: (): void => {
      MutableRef.set(until, Number.POSITIVE_INFINITY);
    },
  };
});
