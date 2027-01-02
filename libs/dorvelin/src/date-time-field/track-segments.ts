import { Effect, Array as Arr, Option, Predicate, Record as Rec, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";

import { behavior } from "#/behavior.ts";
import { KEY } from "#/keys.ts";
import { PLACE_STEP, SINGLE_UNIT } from "#/numbers.ts";

import { Unit } from "./segments.ts";

/**
 * @hime5 dorvelin.date-time-field.message
 * @internal
 */
export const FieldMessage = UiSchema.TaggedEnum({
  Typed: { unit: Unit, text: Schema.String },
  Stepped: { unit: Unit, by: Schema.Finite },
  Emptied: { unit: Unit },
  TurnedPeriod: { afternoon: Schema.Boolean },
  Left: {},
  Renewed: {},
});

type Message = typeof FieldMessage.Type;

/** @internal */
export const keyMessage = (
  unit: typeof Unit.Type,
  page: number,
  key: string,
): Option.Option<Message> => {
  const steps: Readonly<Record<string, number>> = {
    ArrowUp: 1,
    ArrowDown: -1,
    PageUp: page,
    PageDown: -page,
  };
  if (key === KEY.Backspace || key === "Delete") {
    return Option.some(FieldMessage.Emptied({ unit }));
  }
  if (key === KEY.Enter) {
    return Option.some(FieldMessage.Left());
  }
  return pipe(
    Rec.get(steps, key),
    Option.map((by) => FieldMessage.Stepped({ unit, by })),
  );
};

const moveSegment = (node: HTMLElement, target: Node, by: number): Effect.Effect<void> =>
  Effect.sync(() => {
    const segments = [...node.querySelectorAll<HTMLElement>("[data-segment]")];
    const next = pipe(
      segments,
      Arr.findFirstIndex((segment) => segment.isSameNode(target)),
      Option.flatMap((place) => Arr.get(segments, place + by)),
    );
    if (Option.isSome(next)) {
      next.value.focus();
    }
  });

/**
 * @internal
 */
export const TrackSegments = behavior<"left">()(
  "DorvelinTrackSegments",
  {},
  ({ node, signal, tell, run }) =>
    Effect.sync(() => {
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
      const steps = new Map<string, number>([
        [KEY.ArrowLeft, -PLACE_STEP],
        [KEY.ArrowRight, SINGLE_UNIT],
      ]);
      node.addEventListener(
        "keydown",
        (event) => {
          const { target } = event;
          const by = steps.get(event.key);
          if (Predicate.isNotUndefined(by) && !event.altKey && target instanceof Node) {
            event.preventDefault();
            run(moveSegment(node, target, by));
          }
        },
        { signal },
      );
    }),
);
