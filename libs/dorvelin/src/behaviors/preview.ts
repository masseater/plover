import { Effect, MutableRef, Option, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";

import { behavior } from "#/behavior.ts";
import { KEY } from "#/keys.ts";

import { markedBy } from "./connect.ts";

/** @hime5 dorvelin.behaviors.preview-attribute */
const PREVIEW = "data-preview";

/**
 * @hime5 dorvelin.behaviors.preview-told
 * @stability experimental
 */
export const PreviewTold = UiSchema.TaggedEnum({
  Shown: { value: Schema.String },
  Cleared: {},
  Picked: { value: Schema.String },
});

/** @stability experimental */
export const previewEvents = (): typeof PreviewTold => PreviewTold;

/** @stability experimental */
export const TrackPreview = behavior<typeof PreviewTold.Type>()(
  "DorvelinTrackPreview",
  {},
  ({ node, signal, tell }) =>
    Effect.sync(() => {
      const shown = MutableRef.make(Option.none<string>());
      const show = ({ target }: Event): void => {
        const value = markedBy(target, PREVIEW);
        const before = MutableRef.getAndSet(shown, value);
        if (Option.getOrNull(before) === Option.getOrNull(value)) {
          return;
        }
        tell(
          Option.match(value, {
            onNone: () => PreviewTold.Cleared(),
            onSome: (previewed) => PreviewTold.Shown({ value: previewed }),
          }),
        );
      };
      const clear = (): void => {
        if (pipe(MutableRef.getAndSet(shown, Option.none()), Option.isSome)) {
          tell(PreviewTold.Cleared());
        }
      };
      node.addEventListener("pointerover", show, { signal });
      node.addEventListener("focusin", show, { signal });
      node.addEventListener("pointerleave", clear, { signal });
      node.addEventListener("focusout", clear, { signal });
      node.addEventListener(
        "keydown",
        ({ key }) => {
          if (key === KEY.Escape) {
            clear();
          }
        },
        { signal },
      );
      node.addEventListener(
        "click",
        ({ target }) => {
          pipe(
            markedBy(target, PREVIEW),
            Option.map((value) => {
              MutableRef.set(shown, Option.none());
              tell(PreviewTold.Picked({ value }));
              return value;
            }),
          );
        },
        { signal },
      );
    }),
);
