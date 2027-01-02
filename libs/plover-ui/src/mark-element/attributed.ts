import { Option, Record as Rec, pipe } from "effect";

/** @stability experimental */
export interface Attributed<Out> {
  readonly attrs: (attributes: Readonly<Record<string, string | undefined>>) => Out;
}

/** @stability experimental */
export type { Size, Space } from "@r_masseater/plover-theme/define-theme";

/**
 * @hime5 plover.design-system.placement
 * @stability experimental
 */
export type Placement = "start" | "end" | "center" | "stretch" | "baseline" | "between";

/** @stability experimental */
export type Edge = Extract<Placement, "start" | "end">;

/** @stability experimental */
export type Align = Exclude<Placement, "between">;

/** @stability experimental */
export type Justify = Exclude<Placement, "stretch" | "baseline">;

/** @hime5 plover.design-system.mark */
type Mark = Option.Option<string> | string | undefined;

const markOf = (mark: Mark): Option.Option<string> => {
  if (Option.isOption(mark)) {
    return mark;
  }
  return Option.fromUndefinedOr(mark);
};

/** @internal */
export const trait = <Out>(
  element: Attributed<Out>,
  attributes: Readonly<Record<string, Mark>>,
): Out => element.attrs(pipe(attributes, Rec.map(markOf), Rec.getSomes));

/** @internal */
export const styled = <Out>(
  element: Attributed<Out>,
  slot: string,
  attributes: Readonly<Record<string, Mark>> = {},
): Out => trait(element, { "data-slot": slot, ...attributes });

/** @internal */
export const shownWhen = (on: boolean | undefined, value: string): Option.Option<string> =>
  Option.liftPredicate(value, () => on === true);

/** @internal */
export const flagged = (on: boolean | undefined): Option.Option<string> => shownWhen(on, "");

/** @internal */
export const numberText = (value: number | undefined): Option.Option<string> =>
  pipe(Option.fromUndefinedOr(value), Option.map(String));
