import { PSEUDO_LOCALE, currentLocale, pseudoOf } from "@r_masseater/plover-model/i18n";
import { Array as Arr, Option, Predicate, Record as Rec, pipe } from "effect";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";

import type { ActClock } from "./act-clock.ts";
import type { ActStage } from "./act-stage.ts";

/**
 * @hime5 plover.design-system.act-score.act-node
 * @stability experimental
 */
export interface ActNode {
  readonly tag: string;
  readonly name?: string;
  readonly attrs?: Readonly<Record<string, string>>;
  readonly text?: string;
  readonly children?: readonly ActNode[];
}

/**
 * @hime5 plover.design-system.act-score.baked-act
 * @stability experimental
 */
export interface BakedAct {
  readonly kind: "baked";
  readonly clock: ActClock;
  readonly stage?: ActStage;
  readonly still: number;
  readonly images: Readonly<Record<string, string>>;
  readonly scores: Readonly<Record<string, ActNode>>;
}

/** @hime5 plover.design-system.act-score.container */
interface Container {
  readonly children: (...children: readonly View.Input<never>[]) => View.Content<never>;
}

/** @hime5 plover.design-system.act-score.element */
interface Element {
  readonly attrs: (attributes: Readonly<Record<string, string>>) => View.Content<never>;
}

const isElement: Predicate.Refinement<unknown, Element> = (value): value is Element =>
  Predicate.hasProperty(value, "attrs");

const isContainer: Predicate.Refinement<unknown, Container> = (value): value is Container =>
  Predicate.hasProperty(value, "children") && Predicate.isFunction(value.children);

/** @hime5 plover.design-system.act-score.manner */
interface Manner {
  readonly written: (text: string) => string;
  readonly images: BakedAct["images"];
}

const attributesOf = (
  { name, attrs = {} }: ActNode,
  { images }: Manner,
): Readonly<Record<string, string>> => {
  const placed = pipe(
    attrs,
    Rec.map((value) => images[value] ?? value),
  );
  return Option.match(Option.fromUndefinedOr(name), {
    onNone: () => placed,
    onSome: (found) => ({ class: found, ...placed }),
  });
};

const drawn =
  (manner: Manner) =>
  (node: ActNode): readonly View.Input<never>[] => {
    const inner = [
      ...pipe(Option.toArray(Option.fromUndefinedOr(node.text)), Arr.map(manner.written)),
      ...pipe(node.children ?? [], Arr.flatMap(drawn(manner))),
    ];
    if (node.tag === "") {
      return inner;
    }
    return pipe(
      Rec.get(Html.tags, node.tag),
      Option.filter(isElement),
      Option.map((element) => element.attrs(attributesOf(node, manner))),
      Option.map((element): View.Input<never> => {
        if (Arr.isReadonlyArrayNonEmpty(inner) && isContainer(element)) {
          return element.children(...inner);
        }
        return element;
      }),
      Option.toArray,
    );
  };

const asWritten = (text: string): string => text;

const wordingIn = (locale: ReturnType<typeof currentLocale>): Manner["written"] => {
  if (Option.contains(locale, PSEUDO_LOCALE)) {
    return pseudoOf;
  }
  return asWritten;
};

/** @internal */
export const scoreOf = ({ scores, images }: BakedAct): readonly View.Input<never>[] => {
  const locale = currentLocale();
  const manner = { written: wordingIn(locale), images };
  return pipe(
    locale,
    Option.flatMap((name) => Rec.get(scores, name)),
    Option.orElse(() => Arr.head(Rec.values(scores))),
    Option.toArray,
    Arr.flatMap(drawn(manner)),
  );
};
