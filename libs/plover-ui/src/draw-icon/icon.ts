import { Option, Array as Arr, Match, Record as Rec, Result, pipe } from "effect";
import type { Html } from "effect/ui/html";
import type { IconNode } from "lucide";

import { flagged } from "#/mark-element/index.ts";
import type { Size, SvgIconElement } from "#/mark-element/index.ts";

/** @hime5 plover.design-system.icon-size */
const ICON_SIZE = "24";

/**
 * @hime5 plover.design-system.svg-attributes
 * @internal
 */
export const SVG_ATTRIBUTES = {
  viewBox: `0 0 ${ICON_SIZE} ${ICON_SIZE}`,
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "2",
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
  "aria-hidden": "true",
  "data-slot": "icon",
} as const;

const attributesOf = (
  attrs: Readonly<Record<string, string | number | undefined>>,
): Readonly<Record<string, string>> =>
  Rec.filterMap(attrs, (value) =>
    pipe(
      Result.fromNullishOr(value, () => value),
      Result.map(String),
    ),
  );

/** @stability experimental */
export type IconSize = Extract<Size, "sm" | "md" | "lg">;

/** @stability experimental */
export const Icon = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{
    node: IconNode;
    size?: IconSize | undefined;
    directional?: boolean | undefined;
  }>,
): SvgIconElement<Msg> => {
  const { node } = options;
  return html.svg
    .attrs({
      ...SVG_ATTRIBUTES,
      "data-size": options.size,
      "data-directional": Option.getOrUndefined(flagged(options.directional)),
    })
    .children(
      pipe(
        node,
        Arr.map(([tag, attrs]) =>
          Match.value(tag).pipe(
            Match.when("circle", () => html.circle.attrs(attributesOf(attrs))),
            Match.when("ellipse", () => html.ellipse.attrs(attributesOf(attrs))),
            Match.when("line", () => html.line.attrs(attributesOf(attrs))),
            Match.when("polygon", () => html.polygon.attrs(attributesOf(attrs))),
            Match.when("polyline", () => html.polyline.attrs(attributesOf(attrs))),
            Match.when("rect", () => html.rect.attrs(attributesOf(attrs))),
            Match.orElse(() => html.path.attrs(attributesOf(attrs))),
          ),
        ),
      ),
    );
};
