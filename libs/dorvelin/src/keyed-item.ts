import type { View } from "effect/ui";

/** @internal */
export type Keyed<Tag extends string = "div"> = View.PartTarget<Tag> & {
  readonly key: (key: string) => View.PartTarget<Tag>;
};

/** @internal */
export interface PickedItem<Element> {
  readonly element: Element;
  readonly value: string;
}
