import { Effect, MutableRef, Option, Schema, pipe } from "effect";

import { behavior } from "#/behavior.ts";
import { held } from "#/motion/index.ts";
import { FULL_SHARE, LOWEST_ALLOWED, ORIGIN, PLACE_STEP, SINGLE_UNIT } from "#/numbers.ts";

/** @hime5 dorvelin.behaviors.settle-millis */
const SETTLE = 120;

/** @hime5 dorvelin.behaviors.page */
const PAGE = 5;

/** @hime5 dorvelin.behaviors.wheel-keys */
const KEYS: Readonly<Record<string, number>> = {
  ArrowUp: -1,
  ArrowDown: 1,
  PageUp: -PAGE,
  PageDown: PAGE,
  Home: Number.NEGATIVE_INFINITY,
  End: Number.POSITIVE_INFINITY,
};

const itemSize = (node: HTMLElement): number =>
  pipe(
    Option.fromNullOr(node.firstElementChild),
    Option.map((item) => item.getBoundingClientRect().height),
    Option.filter((height) => height > ORIGIN),
    Option.getOrElse(() => SINGLE_UNIT),
  );

const latestOnly = (
  after: (millis: number, act: () => void) => () => void,
  millis: number,
): ((act: () => void) => void) => {
  const waiting = MutableRef.make(Option.none<() => void>());
  return (act) => {
    const next = Option.some(after(millis, act));
    pipe(
      MutableRef.getAndSet(waiting, next),
      Option.map((cancel) => {
        cancel();
        return cancel;
      }),
    );
  };
};

/** @stability experimental */
export const TrackWheelPicker = behavior<number>()(
  "DorvelinTrackWheelPicker",
  { index: Schema.Finite, count: Schema.Finite },
  ({ node, signal, latest, tell, whenChanged, after }) =>
    Effect.sync(() => {
      const settling = latestOnly(after, SETTLE);
      node.style.overflowY = "auto";
      node.style.scrollSnapType = "y mandatory";
      const show = (how: ScrollBehavior): void => {
        const top = latest().index * itemSize(node);
        if (Math.abs(node.scrollTop - top) > FULL_SHARE) {
          node.scrollTo({ top, behavior: how });
        }
      };
      const settle = (): void => {
        const { index, count } = latest();
        const next = held(
          Math.round(node.scrollTop / itemSize(node)),
          LOWEST_ALLOWED,
          count - PLACE_STEP,
        );
        if (next !== index) {
          tell(next);
        }
      };
      show("instant");
      whenChanged(() => {
        show("smooth");
      });
      node.addEventListener(
        "scroll",
        () => {
          settling(settle);
        },
        { signal },
      );
      node.addEventListener(
        "keydown",
        (event) => {
          pipe(
            Option.fromUndefinedOr(KEYS[event.key]),
            Option.map((by) => {
              const { index, count } = latest();
              event.preventDefault();
              tell(held(index + by, LOWEST_ALLOWED, count - PLACE_STEP));
              return by;
            }),
          );
        },
        { signal },
      );
    }),
);
