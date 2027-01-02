import { Effect, Array as Arr, Option, Schema, String as Str, pipe } from "effect";

import { behavior, isSettled, trackPull } from "#/behaviors/index.ts";
import type { Way } from "#/behaviors/index.ts";
import { PERCENT_SCALE } from "#/numbers.ts";
import { ownGestures } from "#/own-gestures.ts";

/**
 * @hime5 dorvelin.resizable.pulled
 * @internal
 */
export const Pulled = Schema.Struct({ settled: Schema.Boolean, by: Schema.Finite });

type AnyPull = typeof Pulled.Type;

const shareOf = (root: HTMLElement, { dx, dy }: Way): number => {
  const { width, height } = root.getBoundingClientRect();
  if (root.matches("[data-resizable=vertical]")) {
    return dy / height;
  }
  if (getComputedStyle(root).direction === "rtl") {
    return -dx / width;
  }
  return dx / width;
};

/**
 * @internal
 */
export const TrackHandle = behavior<{ readonly handle: number; readonly pull: AnyPull }>()(
  "DorvelinTrackHandle",
  { disabled: Schema.Boolean, handle: Schema.Finite },
  ({ node, signal, latest, tell }) =>
    Effect.gen(function* attach() {
      yield* ownGestures(node);
      yield* trackPull(node, {
        signal,
        accepts: () => !latest().disabled,
        pulled: ({ phase, dx, dy }) => {
          const root = node.closest("[data-resizable]");
          if (root instanceof HTMLElement) {
            const by = shareOf(root, { dx, dy }) * PERCENT_SCALE;
            tell({
              handle: latest().handle,
              pull: { settled: isSettled(phase), by: by * Number(phase !== "cancel") },
            });
          }
        },
      });
    }),
);

/** @hime5 dorvelin.resizable.separator */
const SEPARATOR = " ";

/**
 * @internal
 */
export const KeepSizes = behavior<readonly number[]>()(
  "DorvelinKeepSizes",
  { name: Schema.optional(Schema.String), sizes: Schema.Array(Schema.Finite) },
  ({ latest, whenChanged, tell }) =>
    Effect.sync(() => {
      const { name } = latest();
      const store = pipe(
        Option.fromUndefinedOr(name),
        Option.flatMap((key) =>
          pipe(
            Option.liftThrowable(() => globalThis.localStorage)(),
            Option.map((storage) => ({ key, storage })),
          ),
        ),
      );
      if (Option.isNone(store)) {
        return;
      }
      const { key, storage } = store.value;
      const kept = pipe(
        Option.fromNullOr(storage.getItem(key)),
        Option.map((text) => pipe(text, Str.split(SEPARATOR), Arr.map(Number))),
      );
      if (Option.isSome(kept)) {
        tell(kept.value);
      }
      whenChanged(({ sizes }) => {
        storage.setItem(key, pipe(sizes, Arr.map(String), Arr.join(SEPARATOR)));
      });
    }),
);
