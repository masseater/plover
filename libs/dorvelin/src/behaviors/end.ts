import { Effect, Array as Arr, Option, Schema, pipe } from "effect";

import { behavior } from "#/behavior.ts";

/** @hime5 dorvelin.behaviors.end-ahead */
const AHEAD = 200;

/** @stability experimental */
export const TrackEnd = behavior<boolean>()(
  "DorvelinTrackEnd",
  { count: Schema.Finite, ahead: Schema.optional(Schema.Finite) },
  ({ node, signal, latest, tell, whenChanged }) =>
    Effect.sync(() => {
      const { ahead = AHEAD } = latest();
      const observer = new IntersectionObserver(
        (entries) => {
          pipe(
            Arr.last(entries),
            Option.map(({ isIntersecting }) => {
              tell(isIntersecting);
              return isIntersecting;
            }),
          );
        },
        { rootMargin: `${ahead}px` },
      );
      observer.observe(node);
      whenChanged(() => {
        observer.unobserve(node);
        observer.observe(node);
      });
      signal.addEventListener("abort", () => {
        observer.disconnect();
      });
    }),
);
