import type { Unreadable } from "@r_masseater/injection-bisect";
import { Array as Arr, Schema } from "effect";
import { UiSchema } from "effect/ui";

import { UnreadableSchema } from "./event.ts";

/**
 * @hime5 injection-bisect-demo.opening.opening
 * @stability experimental
 */
export const Opening = UiSchema.TaggedEnum({
  Idle: {},
  Reading: { name: Schema.String },
  Failed: { name: Schema.String, reason: Schema.String },
  Partial: { name: Schema.String, unreadable: Schema.Array(UnreadableSchema) },
});

/** @stability experimental */
export type OpeningState = typeof Opening.Type;

/** @stability experimental */
export const openedOf = ({
  name,
  unreadable,
}: Readonly<{ name: string; unreadable: readonly Unreadable[] }>): OpeningState => {
  if (Arr.isReadonlyArrayEmpty(unreadable)) {
    return Opening.Idle();
  }
  return Opening.Partial({ name, unreadable });
};

/** @stability experimental */
export const unreadableOf = (opening: OpeningState): readonly Unreadable[] =>
  Opening.match(opening, {
    Idle: () => [],
    Reading: () => [],
    Failed: () => [],
    Partial: ({ unreadable }) => unreadable,
  });
