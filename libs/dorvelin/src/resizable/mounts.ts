import { Array as Arr, Option, Schema, String as Str, pipe } from "effect";

import { behavior, isSettled, trackPull } from "#/behaviors/index.ts";
import type { Way } from "#/behaviors/index.ts";
import { HUNDRED } from "#/numbers.ts";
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
 * @hime5 dorvelin.resizable.track-handle
 * @internal
 */
export const TrackHandle = behavior<{ readonly handle: number; readonly pull: AnyPull }>()(
  "DorvelinTrackHandle",
  { disabled: Schema.Boolean, handle: Schema.Finite },
  ({ node, signal, latest, tell }) => {
    ownGestures(node);
    trackPull(node, {
      signal,
      accepts: () => !latest().disabled,
      pulled: ({ phase, dx, dy }) => {
        const root = node.closest("[data-resizable]");
        if (root instanceof HTMLElement) {
          const by = shareOf(root, { dx, dy }) * HUNDRED;
          tell({
            handle: latest().handle,
            pull: { settled: isSettled(phase), by: by * Number(phase !== "cancel") },
          });
        }
      },
    });
  },
);

/** @hime5 dorvelin.resizable.separator */
const SEPARATOR = " ";

/**
 * @hime5 dorvelin.resizable.keep-sizes
 * @internal
 */
export const KeepSizes = behavior<readonly number[]>()(
  "DorvelinKeepSizes",
  { name: Schema.optional(Schema.String), sizes: Schema.Array(Schema.Finite) },
  ({ latest, whenChanged, tell }) => {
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
  },
);
