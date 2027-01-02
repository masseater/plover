import { Option, Predicate, pipe } from "effect";
import { Html } from "effect/ui/html";

const isTags: Predicate.Refinement<unknown, Html.Tags<never>> = (
  value,
): value is Html.Tags<never> => Predicate.hasProperty(value, "div");

/**
 * @hime5 plover.design-system.act-tags.act-tags
 * @internal
 */
export const ACT_TAGS: readonly Html.Tags<never>[] = pipe(
  Html.tags,
  Option.liftPredicate(isTags),
  Option.toArray,
);
