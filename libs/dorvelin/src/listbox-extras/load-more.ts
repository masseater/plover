import { Array as Arr, Effect, Queue, Schema, Stream, pipe } from "effect";
import type { Scope } from "effect";
import { Mount, UiSchema } from "effect/ui";

/** @hime5 dorvelin.listbox-extras.load-more-ahead */
const AHEAD = "200px";

/**
 * @hime5 dorvelin.listbox-extras.load-more-fields
 * @internal
 */
export const MoreFields = {
  more: Schema.optional(Schema.Boolean),
  loading: Schema.optional(Schema.Boolean),
};

/**
 * @hime5 dorvelin.listbox-extras.load-more-events
 * @stability experimental
 */
export const MoreEvents = UiSchema.TaggedEnum({ RequestedMore: {} });

const observing = (node: Element, reached: () => void): Effect.Effect<void, never, Scope.Scope> =>
  pipe(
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
    ),
    Effect.asVoid,
  );

/** @internal */
export const NearEnd = Mount.makeStream(
  "DorvelinNearEnd",
  { args: { count: Schema.Finite, loading: Schema.Boolean } },
  (node: Element, args, changes) =>
    pipe(
      Stream.concat(Stream.succeed(args), changes),
      Stream.changes,
      Stream.switchMap(({ loading }) => {
        if (loading) {
          return Stream.empty;
        }
        return Stream.callback<boolean>((queue) =>
          observing(node, () => {
            Queue.offerUnsafe(queue, true);
          }),
        );
      }),
    ),
);

/**
 * @hime5 dorvelin.listbox-extras.load-more-option-attributes
 * @internal
 */
export const LOADING_OPTION = {
  role: "option",
  "aria-disabled": "true",
  "aria-selected": "false",
} as const;
