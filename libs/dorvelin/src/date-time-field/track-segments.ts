import { Array as Arr, Option, Predicate, pipe } from "effect";

import { behavior } from "#/behaviors/behavior.ts";
import { ONE } from "#/numbers.ts";

const moveSegment = (node: HTMLElement, target: Node, by: number): void => {
  const segments = [...node.querySelectorAll<HTMLElement>("[data-segment]")];
  const next = pipe(
    segments,
    Arr.findFirstIndex((segment) => segment.isSameNode(target)),
    Option.flatMap((place) => Arr.get(segments, place + by)),
  );
  if (Option.isSome(next)) {
    next.value.focus();
  }
};

/**
 * @hime5 dorvelin.date-time-field.track-segments
 * @internal
 */
export const TrackSegments = behavior<"left">()(
  "DorvelinTrackSegments",
  {},
  ({ node, signal, tell }) => {
    node.addEventListener(
      "focusin",
      ({ target }) => {
        if (target instanceof HTMLInputElement) {
          target.select();
        }
      },
      { signal },
    );
    node.addEventListener(
      "focusout",
      ({ relatedTarget }) => {
        if (!(relatedTarget instanceof Node && node.contains(relatedTarget))) {
          tell("left");
        }
      },
      { signal },
    );
    const steps = new Map([
      ["ArrowLeft", -ONE],
      ["ArrowRight", ONE],
    ]);
    node.addEventListener(
      "keydown",
      (event) => {
        const { target } = event;
        const by = steps.get(event.key);
        if (Predicate.isNotUndefined(by) && !event.altKey && target instanceof Node) {
          event.preventDefault();
          moveSegment(node, target, by);
        }
      },
      { signal },
    );
  },
);
