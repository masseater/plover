import { Effect, Array as Arr, MutableRef, Schema, pipe } from "effect";

import { behavior } from "#/behaviors/index.ts";

/** @hime5 dorvelin.scroll-area.near */
const NEAR = 8;

const isAtEnd = (node: HTMLElement): boolean =>
  node.scrollHeight - node.clientHeight - node.scrollTop <= NEAR;

const observed = (
  node: HTMLElement,
  signal: AbortSignal,
  follow: () => void,
): Effect.Effect<void> =>
  Effect.sync(() => {
    const sizes = new ResizeObserver(follow);
    const watchContent = (): void => {
      for (const child of node.children) {
        sizes.observe(child);
      }
    };
    const changes = new MutationObserver((records) => {
      const grew = pipe(
        records,
        Arr.some(({ target }) => target === node),
      );
      if (grew) {
        watchContent();
      }
      follow();
    });
    sizes.observe(node);
    watchContent();
    changes.observe(node, { childList: true, subtree: true, characterData: true });
    signal.addEventListener("abort", () => {
      sizes.disconnect();
      changes.disconnect();
    });
  });

/** @internal */
export const StickToEnd = behavior<boolean>()(
  "DorvelinStickToEnd",
  { sticks: Schema.Boolean },
  ({ node, signal, latest, tell }) =>
    Effect.gen(function* attach() {
      const atEnd = MutableRef.make(true);
      const report = (): void => {
        const now = isAtEnd(node);
        if (MutableRef.getAndSet(atEnd, now) !== now) {
          tell(now);
        }
      };
      const follow = (): void => {
        if (latest().sticks && MutableRef.get(atEnd)) {
          node.scrollTo({ top: node.scrollHeight, behavior: "instant" });
        }
        report();
      };
      yield* observed(node, signal, follow);
      follow();
      node.addEventListener("scroll", report, { signal });
    }),
);
