import { Array as Arr, Effect, Queue, Stream, pipe } from "effect";
import type { Scope } from "effect";
import { Mount } from "effect/ui";

/** @hime5 plover.near-end.ahead */
const AHEAD = "600px";

const observing = (node: Element, reached: () => void): Effect.Effect<void, never, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const observer = new IntersectionObserver(
        (entries) => {
          if (
            pipe(
              entries,
              Arr.some(({ isIntersecting }) => isIntersecting),
            )
          ) {
            reached();
          }
        },
        { rootMargin: AHEAD },
      );
      observer.observe(node);
      return observer;
    }),
    (observer) =>
      Effect.sync(() => {
        observer.disconnect();
      }),
  ).pipe(Effect.asVoid);

/** @stability experimental */
export const NearEnd = Mount.makeStream("NearEnd", {}, (node: Element) =>
  Stream.callback<boolean>((queue) =>
    observing(node, () => {
      Queue.offerUnsafe(queue, true);
    }),
  ),
);
