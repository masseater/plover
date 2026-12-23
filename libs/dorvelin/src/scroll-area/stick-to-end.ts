import { MutableRef, Schema } from "effect";

import { behavior } from "#/behaviors/index.ts";

/** @hime5 dorvelin.scroll-area.near */
const NEAR = 8;

const isAtEnd = (node: HTMLElement): boolean =>
  node.scrollHeight - node.clientHeight - node.scrollTop <= NEAR;

/** @internal */
export const StickToEnd = behavior<boolean>()(
  "DorvelinStickToEnd",
  { sticks: Schema.Boolean },
  ({ node, signal, latest, tell }) => {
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
    const sizes = new ResizeObserver(follow);
    const changes = new MutationObserver(follow);
    sizes.observe(node);
    changes.observe(node, { childList: true, subtree: true, characterData: true });
    follow();
    node.addEventListener("scroll", report, { signal });
    signal.addEventListener("abort", () => {
      sizes.disconnect();
      changes.disconnect();
    });
  },
);
